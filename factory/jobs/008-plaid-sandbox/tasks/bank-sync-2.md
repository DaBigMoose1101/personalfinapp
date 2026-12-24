target: packages/server/src/bank-sync.ts
markers: changed-months, replace-owned, apply-bank-update

## Functions

```ts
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END apply-bank-update
```

## Context

Signatures used (already imported by the target file):

```ts
// plaid-client.ts
class PlaidError extends Error { code: string | null }
type TransactionPage = { added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[]; next_cursor: string; has_more: boolean; transactions_update_status?: string | null };
type PlaidClient = {
  createLink(signal): Promise<{ linkToken: string; url: string }>;
  linkResult(linkToken, signal): Promise<LinkResult>;
  exchange(publicToken, signal): Promise<{ itemId: string; accessToken: string }>;
  accounts(accessToken, signal): Promise<PlaidAccount[]>;
  liabilities(accessToken, signal): Promise<PlaidLiabilities>;
  refresh(accessToken, signal): Promise<void>;
  transactionPage(accessToken, cursor: string | null, signal): Promise<TransactionPage>;
};
type LinkResult = { status: "waiting" } | { status: "ended" } | { status: "done"; publicToken: string; institutionId: string | null; institution: string };
// plaid-files.ts
type PlaidItem = { itemId: string; accessToken: string; institutionId: string | null; institution: string };
// storage.ts
readDataFile<T>(dir: string, file: DataFile<T>): Promise<T>
writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void>
listTransactionMonths(dir: string): Promise<string[]>            // ["YYYY-MM"], oldest first
readTransactions(dir: string, month: string): Promise<Transaction[]>
writeTransactions(dir: string, month: string, list: Transaction[]): Promise<void>
class DataFileError extends Error
// queue.ts
enqueue<T>(task: () => Promise<T>): Promise<T>
// @finapp/shared/plaid-map
mapAccount(account: PlaidAccount, institution: string): Account | null
mapTransaction(t: PlaidTransaction): Transaction | null   // { id, accountId, date, amountCents, description, merchant, pending, pendingTransactionId }
mapLiabilities(l: PlaidLiabilities): Liability[]          // { accountId, ... }
moveCategory(detailed: string | null): Category | null
```

Declarations at the top of the target file:

```ts
/** How far one bank has been synced. */
export type SyncState = {
  itemId: string;
  cursor: string | null;
  syncedAt: string | null;
  accountIds: string[];
  skippedAccounts: number;
};

const syncStateSchema = z.strictObject({
  itemId: z.string().min(1),
  cursor: z.string().min(1).nullable(),
  syncedAt: z.iso.datetime().nullable(),
  accountIds: z.array(z.string().min(1)),
  skippedAccounts: z.int().min(0),
});

export const SYNC_STATE_FILE: DataFile<SyncState[]> = {
  name: "sync-state.json",
  schema: z.array(syncStateSchema).refine((items) => new Set(items.map((item) => item.itemId)).size === items.length),
  empty: () => [],
};

/** The most times one fetch starts reading transaction pages. */
export const MAX_PAGINATION_ATTEMPTS = 3;

/** What one sync changes, already in the app's shapes. */
export type BankUpdate = {
  accounts: Account[];
  skippedAccounts: number;
  /** Added or changed transactions, one per id. */
  upserts: Transaction[];
  /** Ids of transactions that are gone. No id is also in `upserts`. */
  removed: string[];
  /** Upsert id to the category of a move between accounts. */
  moves: Record<string, Category>;
  liabilities: Liability[];
  cursor: string | null;
  historyComplete: boolean;
};

/** All the transaction pages of one sync, combined. */
export type TransactionChanges = {
  upserts: PlaidTransaction[];
  removed: string[];
  cursor: string | null;
  historyComplete: boolean;
};

```

The target file also has `nextLabels(labels, upserts, moves)`.

## Tests

Tests are in packages/server/src/bank-sync.test.ts. Do not read the test files.

## Constraints

Your context window is small. Everything you need is in this brief: do NOT read any file; call write_function for each marker straight away. Only the imports already in the target file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
