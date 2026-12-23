target: packages/server/src/overview.ts
markers: read-overview

## Current code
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
  const accounts = await readDataFile(dir, ACCOUNTS_FILE);
  const labels = await readDataFile(dir, LABELS_FILE);
  const months = await listTransactionMonths(dir);

  let allTransactions: Transaction[] = [];
  for (const month of months) {
    allTransactions = allTransactions.concat(await readTransactions(dir, month));
  }

  allTransactions.sort((a, b) => {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    if (a.id < b.id) return 1;
    if (a.id > b.id) return -1;
    return 0;
  });

  const overviewTransactions: OverviewTransaction[] = allTransactions.map((tx) => ({
    ...tx,
    category: Object.hasOwn(labels, tx.id) ? labels[tx.id].category : null,
  }));

  const cashFlow = monthlyCashFlow(accounts, allTransactions, labels);

  return {
    accounts,
    transactions: overviewTransactions,
    cashFlow,
  };
}
```

## Output (tsc; tests pass)
```
overview.ts: Object is possibly 'undefined'  (labels[tx.id].category)
```
## Diagnosis
noUncheckedIndexedAccess. Object.hasOwn does not narrow the type.
## Fix
1. Write `labels[tx.id]!.category` in that expression. Change nothing else.

## Context
The type imports are now in the file.

## Tests
packages/server/src/overview.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. No new imports or functions; keep signatures and doc comments. Do not use `any`.
