target: packages/server/src/overview.ts
markers: read-data-set, read-overview

## Functions
```ts
/**
 * Reads one data set directory (`dir`) through storage.ts: accounts (ACCOUNTS_FILE, file
 * order), labels (LABELS_FILE) and transactions (every month from listTransactionMonths, oldest
 * month first, each month in file order; not sorted otherwise). Missing files or a missing
 * directory give empty values. Writes and creates nothing. Storage errors (DataFileError and
 * file system errors) pass through unchanged.
 */
export async function readDataSet(dir: string): Promise<DataSet> {
  throw new Error("not implemented");
}

/**
 * Reads one data set directory (`dir`) through storage.ts and builds the Overview:
 * - accounts: ACCOUNTS_FILE, in file order;
 * - transactions: every month from listTransactionMonths, sorted by `date` then `id`, both
 *   descending (plain string comparison with < and >, not localeCompare). Each gets `category`
 *   from LABELS_FILE: the category of labels[id] if Object.hasOwn(labels, id), else null;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors (DataFileError and file system errors) pass through unchanged.
 * Reads the data with readDataSet.
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
```

## Context
Imports already in the file: monthlyCashFlow, Overview, OverviewTransaction, DataSet (= { accounts, transactions, labels }), Transaction, ACCOUNTS_FILE, LABELS_FILE, listTransactionMonths(dir): Promise<string[]> (oldest first), readDataFile(dir, FILE), readTransactions(dir, month).
readOverview worked before; its result doesn't change. Previous body:
```ts
  const accounts = await readDataFile(dir, ACCOUNTS_FILE);
  const labels = await readDataFile(dir, LABELS_FILE);
  const months = await listTransactionMonths(dir);
  let allTransactions: Transaction[] = [];
  for (const month of months) allTransactions = allTransactions.concat(await readTransactions(dir, month));
  allTransactions.sort((a, b) => {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    if (a.id < b.id) return 1;
    if (a.id > b.id) return -1;
    return 0;
  });
  const overviewTransactions: OverviewTransaction[] = allTransactions.map((tx) => ({
    ...tx,
    category: Object.hasOwn(labels, tx.id) ? labels[tx.id]!.category : null,
  }));
  const cashFlow = monthlyCashFlow(accounts, allTransactions, labels);
  return { accounts, transactions: overviewTransactions, cashFlow };
```

## Tests
packages/server/src/overview.test.ts, and describe readDataSet in packages/server/src/agent-api.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

