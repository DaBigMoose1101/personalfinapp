target: packages/server/src/overview.ts
markers: read-overview

## Functions
```ts
/**
 * Reads one data set directory (`dir`) through storage.ts and builds the Overview:
 * - accounts: ACCOUNTS_FILE, in file order;
 * - transactions: every month from listTransactionMonths, sorted by `date` then `id`, both
 *   descending (plain string comparison with < and >, not localeCompare). Each gets `category`
 *   from LABELS_FILE: the category of labels[id] if Object.hasOwn(labels, id), else null;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors (DataFileError and file system errors) pass through unchanged.
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
```

## Context
From ./storage.ts: readDataFile(dir, ACCOUNTS_FILE) -> Promise<Account[]>; readDataFile(dir, LABELS_FILE) -> Promise<Record<string, Label>>; listTransactionMonths(dir) -> Promise<string[]> (oldest first, [] if missing); readTransactions(dir, month) -> Promise<Transaction[]>. Missing files already give empty values and errors need no handling.
monthlyCashFlow(accounts, transactions, labels) is in packages/shared/src/cash-flow.ts. Overview and OverviewTransaction are in packages/shared/src/overview.ts.

## Tests
packages/server/src/overview.test.ts, first describe block

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. No try/catch.
