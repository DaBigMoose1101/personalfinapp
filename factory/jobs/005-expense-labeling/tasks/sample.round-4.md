target: packages/server/src/sample.ts
markers: write-sample-data

## Functions
```ts
/**
 * Generates the data for `today` (before touching the disk, so an invalid date changes
 * nothing) and writes it to dataSetDir(dataDir, "sample"):
 * 1. removes the transactions/<month>.jsonl files already there (the months from
 *    listTransactionMonths) and no other file,
 * 2. writes ACCOUNTS_FILE, LIABILITIES_FILE, LABELS_FILE, RULES_FILE as {} and CATEGORIES_FILE as [] with
 *    writeDataFile,
 * 3. writes each month's transactions with writeTransactions,
 * 4. deletes the sample set's waiting proposals: deleteRuleProposal for each id from
 *    listProposalIds (so damaged ones too, and no other file).
 * Touches nothing outside the sample directory. Resolves to the generated data.
 */
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  throw new Error("not implemented");
}
```

## Context
CATEGORIES_FILE: packages/server/src/storage.ts.
Previous body of write-sample-data (change only what the doc comment now adds):
```ts
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  const data = generateSampleData(today);
  const dir = dataSetDir(dataDir, "sample");

  // Remove old transaction month files in the sample set
  const oldMonths = await listTransactionMonths(dir);
  for (const month of oldMonths) {
    await rm(join(dir, "transactions", month + ".jsonl"));
  }

  // Write data files
  await writeDataFile(dir, ACCOUNTS_FILE, data.accounts);
  await writeDataFile(dir, LIABILITIES_FILE, data.liabilities);
  await writeDataFile(dir, LABELS_FILE, data.labels);
  await writeDataFile(dir, RULES_FILE, {});

  // Group transactions by month
  const monthMap: Record<string, Transaction[]> = {};
  for (const txn of data.transactions) {
    const month = txn.date.slice(0, 7);
    if (!monthMap[month]) {
      monthMap[month] = [];
    }
    monthMap[month].push(txn);
  }

  // Write each month's transactions
  for (const [month, list] of Object.entries(monthMap)) {
    await writeTransactions(dir, month, list);
  }

  // Delete the sample set's waiting proposals
  const proposalIds = await listProposalIds(dir);
  for (const id of proposalIds) {
    await deleteRuleProposal(dir, id);
  }

  return data;
}

```


## Tests
packages/server/src/sample.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

