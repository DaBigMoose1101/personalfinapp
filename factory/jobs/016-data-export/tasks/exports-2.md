target: packages/server/src/exports.ts
markers: save-export

## Functions

```ts
// FACTORY:BEGIN save-export
/**
 * Runs inside enqueue (the whole thing): builds the export with buildExport and writes it with
 * writeFileAtomic to join(dir, EXPORTS_DIR, fileName), replacing an earlier one. Resolves to
 * { dataSet, format, file: "exports/<fileName>" (relative, with "/"), rows } and nothing else:
 * never a full path or file contents. If building fails nothing is written and an earlier file
 * stays. Errors pass through.
 */
export function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {
  throw new Error("not implemented");
}
// FACTORY:END save-export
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
