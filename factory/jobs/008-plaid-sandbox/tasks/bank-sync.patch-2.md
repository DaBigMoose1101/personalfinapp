target: packages/server/src/bank-sync.ts
markers: next-labels, changed-months

## Current code

```ts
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
      const pendingLabel = labels[tx.pendingTransactionId]!;
      const hasNewLabel = Object.hasOwn(result, newId);

      if (!hasNewLabel) {
        // New id has no label, copy the pending label
        result[newId] = pendingLabel;
      } else if (result[newId]!.setBy === "agent" && pendingLabel.setBy === "user") {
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
  const transactionsEqual = (a: Transaction[], b: Transaction[]): boolean => {
    if (a.length !== b.length) return false;
    for (const t1 of a) {
      const t2 = b.find(t => t.id === t1.id);
      if (!t2) return false;
      if (
        t1.accountId !== t2.accountId ||
        t1.date !== t2.date ||
        t1.amountCents !== t2.amountCents ||
        t1.description !== t2.description ||
        t1.merchant !== t2.merchant ||
        t1.pending !== t2.pending ||
        t1.pendingTransactionId !== t2.pendingTransactionId
      ) {
        return false;
      }
    }
    return true;
  };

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
```

## Diagnosis and fixes (with the output seen)

`bank-sync.ts(242,25): error TS2322: Type 'string | undefined' is not assignable to type 'string'`. Tests: "moves a changed date ...": expected undefined to deeply equal []; "adds, changes, removes and moves across months": the moved transaction 'a' is still in its old month.
1. nextLabels: `category: moves[newId]!`.
2. changedMonths: an upsert must LEAVE every other month before it is added to the month of its date. First remove, from every month, every id that is in `removed` or is the id of an upsert whose date is in a different month (simplest: collect a Set of all upsert ids and removed ids, filter every month by it, then push each upsert into the month of its date). Keep the comparison against the original months so unchanged months are not returned; it ignores order.

## Context

transactionsEqual stays a local arrow.

## Tests

packages/server/src/bank-sync.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions. Strict TypeScript with noUncheckedIndexedAccess.
