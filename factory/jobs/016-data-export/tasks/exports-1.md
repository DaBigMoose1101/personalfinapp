target: packages/server/src/exports.ts
markers: read-export-source, build-export

## Functions

```ts
// FACTORY:BEGIN read-export-source
/**
 * The ExportSource for one data set, reading only the files that data set needs, so a damaged
 * file it doesn't use doesn't matter. Start from empty values
 * { data: { accounts: [], transactions: [], labels: {} }, debts: [], budgets: {}, goals: {},
 * rules: {} } and fill in:
 * - "transactions", "cash-flow", "spending": data = await readDataSet(dir);
 * - "accounts": data.accounts = await readDataFile(dir, ACCOUNTS_FILE);
 * - "debts": data = await readDataSet(dir), debts = (await readDebtPayoff(dir, data)).debts;
 * - "budgets" / "goals" / "rules": that record = await readDataFile(dir, BUDGETS_FILE /
 *   GOALS_FILE / RULES_FILE).
 * Writes and creates nothing. Storage errors (DataFileError) pass through.
 */
async function readExportSource(dir: string, dataSet: ExportDataSet): Promise<ExportSource> {
  throw new Error("not implemented");
}
// FACTORY:END read-export-source
// FACTORY:BEGIN build-export
/**
 * The export of one data set of the directory `dir`, in memory; writes and creates nothing.
 * table = exportTable(await readExportSource(dir, input.dataSet), input.dataSet). body is
 * Buffer.from(toCsv(table), "utf8") for "csv", or toXlsx(table, input.dataSet) for "xlsx".
 * fileName = exportFileName(input.dataSet, input.format), contentType =
 * CONTENT_TYPES[input.format], rows = table.rows.length.
 * If toXlsx throws a RangeError with the message "Too many rows for Excel", throw
 * ChangeError(400, TOO_MANY_ROWS) instead; every other error passes through.
 */
export async function buildExport(dir: string, input: ExportInput): Promise<BuiltExport> {
  throw new Error("not implemented");
}
// FACTORY:END build-export
```

## Context
Everything you need is here and in packages/server/src/exports.ts. Do NOT read other files: they are large and will overflow your context.

```ts
// already imported in exports.ts
readDataSet(dir: string): Promise<{ accounts; transactions; labels }>
readDebtPayoff(dir: string, data: { accounts; transactions }): Promise<{ debts: Debt[]; /* more */ }>
readDataFile<T>(dir: string, file: DataFile<T>): Promise<T>   // ACCOUNTS_FILE, BUDGETS_FILE, GOALS_FILE, RULES_FILE
writeFileAtomic(path: string, content: string | Buffer): Promise<void>   // creates parent folders
enqueue<T>(task: () => Promise<T>): Promise<T>
new ChangeError(status: 400 | 404, message: string)
exportTable(source: ExportSource, dataSet: ExportDataSet): Table   // Table = { columns; rows }
toCsv(table: Table): string
toXlsx(table: Table, sheetName: string): Buffer
exportFileName(dataSet, format): string
type ExportInput = { dataSet: ExportDataSet; format: ExportFormat }
```

## Tests
packages/server/src/exports.test.ts (do not read it)

## Constraints
No new top-level functions or imports. Keep signatures and doc comments. TypeScript strict.
