target: packages/server/src/sample.ts
markers: generate-sample-data, write-sample-data

## Functions
```ts
/**
 * A year of made-up finances from coverageStart(today) through `today`, nothing later.
 * Pure: no clock, disk or Math.random; the same `today` gives deeply equal output. An invalid
 * date throws parseDay's RangeError (call parseDay(today) first).
 *
 * Use one createRandom(SEED) for everything, and start balances as a copy of
 * OPENING_BALANCES (never change the constant). For each day in order:
 * 1. interestEntries(date, balances) using the balances at the start of the day,
 * 2. then checkingEntries, paymentEntries, cardEntries,
 * and for each of those entries, in that order, keep it and add its amount to its account's
 * balance unless isPending. Then return accounts from sampleAccounts(balances), liabilities
 * from sampleLiabilities(today), and transactions and labels from toRecords.
 */
export function generateSampleData(today: string): SampleData {
  throw new Error("not implemented");
}

/**
 * Generates the data for `today` (before touching the disk, so an invalid date changes
 * nothing) and writes it to dataSetDir(dataDir, "sample"):
 * 1. removes the transactions/<month>.jsonl files already there (the months from
 *    listTransactionMonths) and no other file,
 * 2. writes ACCOUNTS_FILE, LIABILITIES_FILE, LABELS_FILE, and RULES_FILE as {} with
 *    writeDataFile,
 * 3. writes each month's transactions with writeTransactions.
 * Touches nothing outside the sample directory. Resolves to the generated data.
 */
export async function writeSampleData(dataDir: string, today: string): Promise<SampleData> {
  throw new Error("not implemented");
}
```

## Context
Interfaces, constants (CHECKING etc., OPENING_BALANCES, PAYEES, SEED, FIRST_PAYDAY, DAY_MS) are at the top of packages/server/src/sample.ts (lines 1-95); read them. Data types are in packages/shared/src/schemas.ts. All date work uses UTC. The other helpers in the file are written; read their doc comments. Storage functions are in packages/server/src/storage.ts.

## Tests
packages/server/src/sample.test.ts: sample data, writeSampleData

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
