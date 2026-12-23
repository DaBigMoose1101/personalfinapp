target: packages/server/src/sample.ts
markers: write-sample-data

## Functions

### write-sample-data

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
 * 5. deletes the sample set's charts: deleteChart for each id from listChartIds (so damaged ones
 *    too, and no other file).
 */
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  throw new Error("not implemented");
}
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

```ts
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  const data = generateSampleData(today);
  const dir = dataSetDir(dataDir, "sample");

  // 1. Remove old transaction month files in the sample set
  const oldMonths = await listTransactionMonths(dir);
  for (const month of oldMonths) {
    await rm(join(dir, "transactions", month + ".jsonl"));
  }

  // 2. Write data files
  await writeDataFile(dir, ACCOUNTS_FILE, data.accounts);
  await writeDataFile(dir, LIABILITIES_FILE, data.liabilities);
  await writeDataFile(dir, LABELS_FILE, data.labels);
  await writeDataFile(dir, RULES_FILE, {});
  await writeDataFile(dir, CATEGORIES_FILE, []);

  // 3. Write each month's transactions
  const monthMap: Record<string, Transaction[]> = {};
  for (const txn of data.transactions) {
    const month = txn.date.slice(0, 7);
    if (!monthMap[month]) {
      monthMap[month] = [];
    }
    monthMap[month].push(txn);
  }

  for (const [month, list] of Object.entries(monthMap)) {
    await writeTransactions(dir, month, list);
  }

  // 4. Delete the sample set's waiting proposals
  const proposalIds = await listProposalIds(dir);
  for (const id of proposalIds) {
    await deleteRuleProposal(dir, id);
  }

  return data;
}
```

## Context

`listChartIds(dir)` and `deleteChart(dir, id)` are imported from storage.ts.

## Tests

packages/server/src/sample.test.ts, "removes the sample set's charts..." and the other writeSampleData tests.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

