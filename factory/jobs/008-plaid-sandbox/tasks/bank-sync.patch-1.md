target: packages/server/src/bank-sync.ts
markers: fetch-transactions, next-labels, changed-months, replace-owned, apply-bank-update

## Current code

```ts
// FACTORY:BEGIN fetch-transactions
/**
 * Reads client.transactionPage(accessToken, cursor, signal) again and again, each time with the
 * previous next_cursor, until has_more is false. Pages are combined in order with a Map, so each
 * transaction id ends as exactly one upsert (added or modified; the latest wins) or one removal
 * (a later removal cancels an upsert, and a later upsert cancels a removal; within one page apply
 * added, then modified, then removed). `cursor` of the result is the last next_cursor, or null if
 * it is "". historyComplete: the last page's transactions_update_status is
 * "HISTORICAL_UPDATE_COMPLETE".
 * If a page rejects with a PlaidError whose code is "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION",
 * drop everything collected and start again from the original `cursor`; after
 * MAX_PAGINATION_ATTEMPTS attempts reject with that error. Other errors are not caught.
 */
export async function fetchTransactions(client: PlaidClient, accessToken: string, cursor: string | null, signal: AbortSignal): Promise<TransactionChanges> {
  let attempts = 0;
  while (true) {
    attempts++;
    const upsertsMap = new Map<string, PlaidTransaction>();
    const removedSet = new Set<string>();
    let lastCursor: string | null = null;
    let historyComplete = false;

    try {
      let currentCursor: string | null = cursor;
      while (true) {
        const page = await client.transactionPage(accessToken, currentCursor, signal);
        lastCursor = page.next_cursor === "" ? null : page.next_cursor;
        historyComplete = page.transactions_update_status === "HISTORICAL_UPDATE_COMPLETE";

        for (const t of page.added) {
          upsertsMap.set(t.transaction_id, t);
        }
        for (const t of page.modified) {
          upsertsMap.set(t.transaction_id, t);
        }
        for (const r of page.removed) {
          upsertsMap.delete(r.transaction_id);
          removedSet.add(r.transaction_id);
        }

        if (!page.has_more) {
          break;
        }
        currentCursor = page.next_cursor === "" ? null : page.next_cursor;
      }

      return {
        upserts: Array.from(upsertsMap.values()),
        removed: Array.from(removedSet),
        cursor: lastCursor,
        historyComplete,
      };
    } catch (err) {
      if (err instanceof PlaidError && err.code === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION") {
        if (attempts >= MAX_PAGINATION_ATTEMPTS) {
          throw err;
        }
        continue;
      }
      throw err;
    }
  }
}
// FACTORY:END fetch-transactions
// FACTORY:BEGIN next-labels
/**
 * The labels after a sync. Returns a new record (built from entries, looked up with
 * Object.hasOwn only); never removes a label and never changes its inputs.
 * For each of `upserts`, in order:
 * 1. if pendingTransactionId is not null and has a label, copy that label to the new id when the new
 *    id has no label, or when the new id's label has setBy "agent" and the pending one has setBy
 *    "user". A user's label is never replaced.
 * 2. if the id still has no label and Object.hasOwn(moves, id), set
 *    { category: moves[id], setBy: "agent" }.
 */
export function nextLabels(labels: Record<string, Label>, upserts: Transaction[], moves: Record<string, Category>): Record<string, Label> {
  const result: Record<string, Label> = { ...labels };

  for (const tx of upserts) {
    const newId = tx.id;

    // Step 1: Check if pendingTransactionId has a label and we should copy it
    if (tx.pendingTransactionId !== null && Object.hasOwn(labels, tx.pendingTransactionId)) {
      const pendingLabel = labels[tx.pendingTransactionId];
      const hasNewLabel = Object.hasOwn(result, newId);

      if (!hasNewLabel) {
        // New id has no label, copy the pending label
        result[newId] = pendingLabel;
      } else if (result[newId].setBy === "agent" && pendingLabel.setBy === "user") {
        // New id's label is from agent, pending is from user — copy user's label
        result[newId] = pendingLabel;
      }
      // Otherwise: new id already has a user label (never replace) or agent label (keep agent)
    }

    // Step 2: If still no label and moves has this id, set agent category
    if (!Object.hasOwn(result, newId) && Object.hasOwn(moves, newId)) {
      result[newId] = { category: moves[newId], setBy: "agent" };
    }
  }

  return result;
}
// FACTORY:END next-labels
// FACTORY:BEGIN changed-months
/**
 * Applies removals and upserts by id across all months. `months` maps "YYYY-MM" to that month's
 * stored transactions. An upsert goes to the month of its date (date.slice(0, 7)) and leaves every
 * other month, so no id is in two months; a removed id leaves every month. Returns a Map holding
 * only the months whose content differs (a month that lost its last transaction maps to []; a new
 * month is included). Compare contents regardless of order (by id and every field of
 * Transaction), so applying the same changes again returns an empty Map. Does not change its inputs.
 */
export function changedMonths(months: Map<string, Transaction[]>, upserts: Transaction[], removed: string[]): Map<string, Transaction[]> {
  // Deep-copy all existing months so we never mutate the input Map
  const working = new Map<string, Transaction[]>();
  for (const [month, txns] of months) {
    working.set(month, [...txns]);
  }

  // Apply upserts: place each by its month, replacing or appending by id
  for (const upsert of upserts) {
    const month = upsert.date.slice(0, 7);
    const list = working.get(month) || [];
    const idx = list.findIndex(t => t.id === upsert.id);
    if (idx >= 0) {
      list[idx] = upsert;
    } else {
      list.push(upsert);
    }
    working.set(month, list);
  }

  // Apply removals: strip every removed id from every month
  for (const removedId of removed) {
    for (const [month, txns] of working) {
      const filtered = txns.filter(t => t.id !== removedId);
      if (filtered.length !== txns.length) {
        working.set(month, filtered);
      }
    }
  }

  // Compare each month to its original and collect only the changed ones
  const result = new Map<string, Transaction[]>();
  for (const [month, txns] of working) {
    const original = months.get(month);
    if (!transactionsEqual(txns, original || [])) {
      result.set(month, txns);
    }
  }
  return result;
}
// FACTORY:END changed-months
// FACTORY:BEGIN replace-owned
/**
 * `existing` with one bank's entries replaced: drops every item whose key is in `owned` and puts all
 * of `next` where the first dropped item was (at the end if none was dropped). Other items keep
 * their order. Also drops an existing item whose key equals the key of one in `next`. So doing it
 * again with the same arguments gives the same array. Does not change its inputs.
 */
export function replaceOwned<T>(existing: T[], next: T[], owned: Set<string>, key: (item: T) => string): T[] {
  // Build a set of keys from next for O(1) lookup
  const nextKeys = new Set(next.map(key));

  // Find the first index whose key is in owned (insertion point)
  let insertIndex = existing.length;
  for (let i = 0; i < existing.length; i++) {
    if (owned.has(key(existing[i]))) {
      insertIndex = i;
      break;
    }
  }

  // Build the result: items before insertIndex that survive, then all of next, then items after
  const result: T[] = [];

  // Items before the first dropped item that are not dropped
  for (let i = 0; i < insertIndex; i++) {
    const k = key(existing[i]);
    if (!owned.has(k) && !nextKeys.has(k)) {
      result.push(existing[i]);
    }
  }

  // Insert all of next
  for (const item of next) {
    result.push(item);
  }

  // Items after the first dropped item that are not dropped
  for (let i = insertIndex; i < existing.length; i++) {
    const k = key(existing[i]);
    if (!owned.has(k) && !nextKeys.has(k)) {
      result.push(existing[i]);
    }
  }

  return result;
}
// FACTORY:END replace-owned
// FACTORY:BEGIN apply-bank-update
/**
 * Writes one sync into the data set directory `dir`, as ONE enqueue() task. First read and compute
 * everything (accounts, liabilities, labels, sync state, every transaction month); any read error
 * rejects before the first write. `stored` is the sync state entry with this itemId (accountIds []
 * if none). `owned` = union of stored.accountIds and the ids of update.accounts. Only upserts whose
 * accountId is in `owned` are used (the rest are ignored, for labels too).
 * Then write, in exactly this order, so that repeating an interrupted sync repairs it:
 * 1. LABELS_FILE: nextLabels(...), only if it differs from what was read;
 * 2. each month of changedMonths(...), oldest first, with writeTransactions;
 * 3. ACCOUNTS_FILE: replaceOwned(accounts, update.accounts, owned, a => a.id), then
 *    LIABILITIES_FILE: replaceOwned(liabilities, update.liabilities filtered to the ids of
 *    update.accounts, owned, l => l.accountId) (always write these two with writeDataFile);
 * 4. SYNC_STATE_FILE, last: this bank's entry replaced in place (or appended) by
 *    { itemId, cursor: update.cursor, syncedAt: now.toISOString(), accountIds: [...owned],
 *      skippedAccounts: update.skippedAccounts }, keeping the stored accountIds first, in order.
 * Transactions of an account Plaid no longer returns are kept.
 */
export function applyBankUpdate(dir: string, itemId: string, update: BankUpdate, now: Date): Promise<void> {
  return (async () => {
    // 1. Read all current state (any error rejects before first write)
    const [accounts, liabilities, labels, syncState, monthList] = await Promise.all([
      readDataFile<Account[]>(dir, ACCOUNTS_FILE),
      readDataFile<Liability[]>(dir, LIABILITIES_FILE),
      readDataFile<Label[]>(dir, LABELS_FILE),
      readDataFile<SyncState[]>(dir, SYNC_STATE_FILE),
      listTransactionMonths(dir),
    ]);

    // Build the transaction Map: month -> Transaction[]
    const months = new Map<string, Transaction[]>();
    for (const month of monthList) {
      months.set(month, await readTransactions(dir, month));
    }

    // 2. Find the stored sync state entry for this itemId
    const stored = syncState.find(s => s.itemId === itemId);
    const storedAccountIds = stored?.accountIds ?? [];

    // 3. Compute owned = union of stored.accountIds (first) and update.accounts ids
    const owned = new Set<string>();
    for (const id of storedAccountIds) {
      owned.add(id);
    }
    for (const account of update.accounts) {
      owned.add(account.id);
    }

    // 4. Filter upserts to only those whose accountId is in owned
    const filteredUpserts = update.upserts.filter(t => owned.has(t.accountId));

    // 5. Compute changed months
    const changes = changedMonths(months, filteredUpserts, update.removed);

    // 6. Compute next labels
    const newLabels = nextLabels(labels, filteredUpserts, update.moves);

    // 7. Write in order

    // 7a. LABELS_FILE: only if it differs
    if (!labelsEqual(labels, newLabels)) {
      await writeDataFile(dir, LABELS_FILE, newLabels);
    }

    // 7b. Each changed month, oldest first
    const sortedMonths = [...changes.keys()].sort();
    for (const month of sortedMonths) {
      await writeTransactions(dir, month, changes.get(month)!);
    }

    // 7c. ACCOUNTS_FILE and LIABILITIES_FILE (always write)
    const newAccounts = replaceOwned(accounts, update.accounts, owned, a => a.id);
    await writeDataFile(dir, ACCOUNTS_FILE, newAccounts);

    const ownedAccountIds = new Set(update.accounts.map(a => a.id));
    const filteredLiabilities = update.liabilities.filter(l => ownedAccountIds.has(l.accountId));
    const newLiabilities = replaceOwned(liabilities, filteredLiabilities, owned, l => l.accountId);
    await writeDataFile(dir, LIABILITIES_FILE, newLiabilities);

    // 7d. SYNC_STATE_FILE: replace or append the entry
    const newEntry: SyncState = {
      itemId,
      cursor: update.cursor,
      syncedAt: now.toISOString(),
      accountIds: [...owned],
      skippedAccounts: update.skippedAccounts,
    };

    const idx = syncState.findIndex(s => s.itemId === itemId);
    const newSyncState = [...syncState];
    if (idx >= 0) {
      newSyncState[idx] = newEntry;
    } else {
      newSyncState.push(newEntry);
    }
    await writeDataFile(dir, SYNC_STATE_FILE, newSyncState);
  })();
}
// FACTORY:END apply-bank-update
```

## Diagnosis and fixes (with the output seen)

Seen: `ReferenceError: transactionsEqual is not defined`, `Cannot find name 'labelsEqual'`, `expected [ 'c', 'b' ] to deeply equal [ 'b' ]`, and TS errors "possibly undefined" / "DataFile<Record<...>> is not assignable to DataFile<Label[]>".
1. fetchTransactions: an added or modified id must also be deleted from removedSet (a later upsert cancels an earlier removal).
2. nextLabels: fix the possibly-undefined types with `!`. Keep the behaviour.
3. changedMonths: transactionsEqual does not exist. Write it as a local arrow inside changedMonths: same length, and for every transaction in one there is one with the same id in the other with equal accountId, date, amountCents, description, merchant, pending and pendingTransactionId.
4. replaceOwned: `existing[i]!`; `key(...)` takes a T.
5. applyBankUpdate: it MUST run as one queued task: `return enqueue(async () => { ... });`. labels is a Record<string, Label> (labelsSchema), not an array: remove the explicit type arguments on the readDataFile calls so they are inferred. labelsEqual does not exist: write it as a local arrow (same key count, and every key of one has Object.hasOwn in the other with equal category and setBy).

## Context

enqueue<T>(task: () => Promise<T>): Promise<T> is imported. Label = { category: string; setBy: "user" | "agent" }.

## Tests

packages/server/src/bank-sync.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
