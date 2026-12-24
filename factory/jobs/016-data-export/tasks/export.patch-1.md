target: packages/shared/src/export.ts
markers: export-table, to-csv

## Current code

```ts
// FACTORY:BEGIN export-table
/**
 * The table of one data set: tableOf(dataSet, rows), with rows from transactionRows
 * ("transactions"), accountRows ("accounts"), debtRows ("debts"), cashFlowRows ("cash-flow"),
 * spendingRows ("spending") or planRows ("budgets", "goals", "rules"). No data gives the columns
 * and no rows. Changes none of its inputs.
 */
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
// FACTORY:END export-table
// FACTORY:BEGIN to-csv
/**
 * The table as CSV text: a BOM ("\uFEFF"), a header line with the column names (each as
 * csvCell(name, "text")), then one line per row with csvCell(value, column kind). Cells are
 * joined with ",", and every line, the last one included, ends in "\r\n". Changes nothing.
 */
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
// FACTORY:END to-csv
```

## Output of tsc --noEmit (tests pass)

```
export.ts(269,38): error TS2339: Property 'map' does not exist on type 'never'.
export.ts(269,43): error TS7006: Parameter 'column' implicitly has an 'any' type.
export.ts(330,53): error TS2532: Object is possibly 'undefined'.
```

## Diagnosis and fixes
1. export-table: after handling the other cases, dataSet can only be "budgets" | "goals" | "rules", so the last return is unreachable. Delete it and make the planRows case the unconditional final statement: `return tableOf(dataSet, planRows(source, dataSet));`.
2. to-csv: noUncheckedIndexedAccess. Use `table.columns[i]!.kind`.

## Context
Types at the top of packages/shared/src/export.ts.

## Tests
packages/shared/src/export.test.ts

## Constraints
No new functions or imports. Keep signatures and doc comments.
