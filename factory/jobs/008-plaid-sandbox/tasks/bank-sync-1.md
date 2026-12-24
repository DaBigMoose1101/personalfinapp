target: packages/server/src/bank-sync.ts
markers: fetch-transactions, fetch-liabilities, fetch-bank, next-labels

## Functions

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
  throw new Error("not implemented");
}
// FACTORY:END fetch-transactions

// FACTORY:BEGIN fetch-liabilities
/**
 * mapLiabilities(await client.liabilities(accessToken, signal)). A PlaidError with code
 * "NO_LIABILITY_ACCOUNTS", "PRODUCTS_NOT_SUPPORTED" or "ADDITIONAL_CONSENT_REQUIRED" gives [].
 * Every other error is not caught.
 */
export async function fetchLiabilities(client: PlaidClient, accessToken: string, signal: AbortSignal): Promise<Liability[]> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-liabilities

// FACTORY:BEGIN fetch-bank
/**
 * Fetches one bank, one request at a time: client.accounts(item.accessToken, signal), then
 * fetchTransactions(client, item.accessToken, cursor, signal), then fetchLiabilities. Writes
 * nothing; any error rejects.
 * accounts: mapAccount(account, item.institution) for each, without the nulls; skippedAccounts: how
 * many were null. upserts: mapTransaction of each upsert, without the nulls. removed, cursor and
 * historyComplete as fetched. moves: for each upsert that mapped, moveCategory(
 * personal_finance_category?.detailed ?? null), when not null, keyed by the transaction id (build
 * with Object.fromEntries). liabilities as fetched.
 */
export async function fetchBank(client: PlaidClient, item: PlaidItem, cursor: string | null, signal: AbortSignal): Promise<BankUpdate> {
  throw new Error("not implemented");
}
// FACTORY:END fetch-bank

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
  throw new Error("not implemented");
}
// FACTORY:END next-labels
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

## Tests

Tests are in packages/server/src/bank-sync.test.ts. Do not read the test files.

## Constraints

Your context window is small. Everything you need is in this brief: do NOT read any file; call write_function for each marker straight away. Only the imports already in the target file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
