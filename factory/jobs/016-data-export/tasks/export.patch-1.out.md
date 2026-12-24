# patch export.patch-1

target: packages/shared/src/export.ts
markers: export-table, to-csv

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief:

1. Target file: `packages/shared/src/export.ts`
2. Markers: `export-table`, `to-csv`

Looking at the current code and the diagnosis:

### Fix 1: export-table
The diagnosis says:
- After handling the other cases, `dataSet` can only be "budgets" | "goals" | "rules", so the last return is unreachable.
- Delete the last return statement and make the planRows case the unconditional final statement: `return tableOf(dataSet, planRows(source, dataSet));`.

Current code for export-table:
```ts
export function exportTable(source: ExportSource, dataSet: ExportDataSet): Table {
  if (dataSet === "transactions") return tableOf(dataSet, transactionRows(source));
  if (dataSet === "accounts") return tableOf(dataSet, accountRows(source));
  if (dataSet === "debts") return tableOf(dataSet, debtRows(source));
  if (dataSet === "cash-flow") return tableOf(dataSet, cashFlowRows(source));
  if (dataSet === "spending") return tableOf(dataSet, spendingRows(source));
  if (dataSet === "budgets" || dataSet === "goals" || dataSet === "rules") {
    return tableOf(dataSet, planRows(source, dataSet));
  }
  return { columns: COLUMNS[dataSet].map((column) => ({ ...column })), rows: [] };
}
```

After fix, it should be:
```ts
export function exportTable(source: ExportSource, dataSet: ExportDataSet): Table {
  if (dataSet === "transactions") return tableOf(dataSet, transactionRows(source));
  if (dataSet === "accounts") return tableOf(dataSet, accountRows(source));
  if (dataSet === "debts") return tableOf(dataSet, debtRows(source));
  if (dataSet === "cash-flow") return tableOf(dataSet, cashFlowRows(source));
  if (dataSet === "spending") return tableOf(dataSet, spendingRows(source));
  return tableOf(dataSet, planRows(source, dataSet));
}
```

### Fix 2: to-csv
The diagnosis says:
- Use `table.columns[i]!.kind` to handle `noUncheckedIndexedAccess`.

Current code for to-csv:
```ts
export function toCsv(table: Table): string {
  let csv = "\uFEFF";

  const header = table.columns.map((col) => csvCell(col.name, "text")).join(",");
  csv += header + "\r\n";

  for (const row of table.rows) {
    const line = row.map((cell, i) => csvCell(cell, table.columns[i].kind)).join(",");
    csv += line + "\r\n";
  }

  return csv;
}
```

After fix:
```ts
export function toCsv(table: Table): string {
  let csv = "\uFEFF";

  const header = table.columns.map((col) => csvCell(col.name, "text")).join(",");
  csv += header + "\r\n";

  for (const row of table.rows) {
    const line = row.map((cell, i) => csvCell(cell, table.columns[i]!.kind)).join(",");
    csv += line + "\r\n";
  }

  return csv;
}
```

Wait, the error message says:
```
export.ts(269,38): error TS2339: Property 'map' does not exist on type 'never'.
export.ts(269,43): error TS7006: Parameter 'column' implicitly has an 'any' type.
export.ts(330,53): error TS2532: Object is possibly 'undefined'.
```

Line 269 is probably in the export-table function (the unreachable last return with `COLUMNS[dataSet].map(...)`).
Line 330 is probably in the to-csv function (the `table.columns[i].kind`).

The fixes match what I identified. Let me write the corrected functions.

For export-table, I need to remove the final return statement and make the planRows case unconditional.

For to-csv, I need to add the non-null assertion `!` after `table.columns[i]`.

Let me write both functions now.

### Tool write_function

```
{"marker":"export-table","code":"/**\n * The table of one data set: tableOf(dataSet, rows), with rows from transactionRows\n * (\"transactions\"), accountRows (\"accounts\"), debtRows (\"debts\"), cashFlowRows (\"cash-flow\"),\n * spendingRows (\"spending\") or planRows (\"budgets\", \"goals\", \"rules\"). No data gives the columns\n * and no rows. Changes none of its inputs.\n */\nexport function exportTable(source: ExportSource, dataSet: ExportDataSet): Table {\n  if (dataSet === \"transactions\") return tableOf(dataSet, transactionRows(source));\n  if (dataSet === \"accounts\") return tableOf(dataSet, accountRows(source));\n  if (dataSet === \"debts\") return tableOf(dataSet, debtRows(source));\n  if (dataSet === \"cash-flow\") return tableOf(dataSet, cashFlowRows(source));\n  if (dataSet === \"spending\") return tableOf(dataSet, spendingRows(source));\n  return tableOf(dataSet, planRows(source, dataSet));\n}"}
```

→

```
OK: wrote 14 lines between the export-table markers; still to write: to-csv
```

### Tool write_function

```
{"marker":"to-csv","code":"/**\n * The table as CSV text: a BOM (\"\\uFEFF\"), a header line with the column names (each as\n * csvCell(name, \"text\")), then one line per row with csvCell(value, column kind). Cells are\n * joined with \",\", and every line, the last one included, ends in \"\\r\\n\". Changes nothing.\n */\nexport function toCsv(table: Table): string {\n  let csv = \"\\uFEFF\";\n\n  const header = table.columns.map((col) => csvCell(col.name, \"text\")).join(\",\");\n  csv += header + \"\\r\\n\";\n\n  for (const row of table.rows) {\n    const line = row.map((cell, i) => csvCell(cell, table.columns[i]!.kind)).join(\",\");\n    csv += line + \"\\r\\n\";\n  }\n\n  return csv;\n}"}
```

→

```
OK: wrote 18 lines between the to-csv markers; all functions written
```

## Stopped: every marker written
