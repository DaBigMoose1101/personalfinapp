target: packages/shared/src/export.ts
markers: cents-to-decimal, export-file-name, csv-cell, to-csv

## Functions

```ts
// FACTORY:BEGIN cents-to-decimal
/**
 * Whole cents as a plain decimal number: -123456 is "-1234.56", 5 is "0.05", -5 is "-0.05",
 * 100 is "1.00", 0 and -0 are "0.00". No "$" and no thousands separators. Integer arithmetic
 * only (% and subtraction), never dividing into a fraction and rounding.
 * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer, like
 * formatCents.
 */
export function centsToDecimal(cents: number): string {
  throw new Error("not implemented");
}
// FACTORY:END cents-to-decimal

// FACTORY:BEGIN export-file-name
/** The exported file's name: "<dataSet>.<format>", such as "cash-flow.xlsx". */
export function exportFileName(dataSet: ExportDataSet, format: ExportFormat): string {
  throw new Error("not implemented");
}
// FACTORY:END export-file-name

// FACTORY:BEGIN csv-cell
/**
 * One cell of a CSV line. null is "". By `kind`:
 * - "money": centsToDecimal(value);
 * - "number": String(value); "date": the text as it is;
 * - "text": the text, with a "'" put in front if it matches /^\s*[=+\-@＝＋－＠]/ or starts with a
 *   tab or a carriage return (so a spreadsheet never runs it as a formula). Only text cells get
 *   this: money -1200 stays -12.00.
 * After that, for any kind, a result containing '"', ",", ";", tab, "\r" or "\n" is wrapped in
 * '"' with every '"' inside doubled.
 */
function csvCell(value: Cell, kind: ColumnKind): string {
  throw new Error("not implemented");
}
// FACTORY:END csv-cell

// FACTORY:BEGIN to-csv
/**
 * The table as CSV text: a BOM ("\uFEFF"), a header line with the column names (each as
 * csvCell(name, "text")), then one line per row with csvCell(value, column kind). Cells are
 * joined with ",", and every line, the last one included, ends in "\r\n". Changes nothing.
 */
export function toCsv(table: Table): string {
  throw new Error("not implemented");
}
// FACTORY:END to-csv
```

## Context
- Read the top of packages/shared/src/export.ts: types, COLUMNS, tableOf and the imports.
- flowOf and monthlyCashFlow: packages/shared/src/cash-flow.ts. cleanBankText: packages/shared/src/bank-text.ts. cleanMerchant: packages/shared/src/labels.ts.
- DataSet: packages/shared/src/reports.ts:16. Debt: packages/shared/src/debt-payoff.ts:7. Account, Transaction, Goal: packages/shared/src/schemas.ts.
- formatCents in packages/shared/src/money.ts shows the integer arithmetic and the RangeError.

## Tests
packages/shared/src/export.test.ts (one describe per function; the exportTable cases cover all row functions).

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
- Pure: no zod, no Node imports, never change an input, no money value is -0 (use `x || 0` on non-null money).
- Sort with plain < and >, never localeCompare. Look up labels only with Object.hasOwn.
