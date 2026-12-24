target: packages/shared/src/export.ts
markers: spending-rows, plan-rows, export-table

## Functions

```ts
// FACTORY:BEGIN spending-rows
/**
 * Spending by month and category. For each transaction, contribution =
 * flowOf(type of its account (undefined if unknown), amountCents, category or null).outCents,
 * where category is that of labels[id] if Object.hasOwn(labels, id), else null. A contribution
 * of 0 is skipped. Sum the rest and count them by month (first 7 characters of date) and
 * category name ("unlabeled" for null), in a Map (a category may be called "constructor").
 * A row is [month, category, summed cents (never -0; negative when refunds exceed spending; a
 * group summing to 0 keeps its row), number of transactions]. Order: month descending, then
 * amount descending, then category ascending (plain < and >, not localeCompare).
 */
function spendingRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END spending-rows

// FACTORY:BEGIN plan-rows
/**
 * The rows of the three stored records, each from Object.entries, sorted by its first cell's
 * key with plain < and > (not localeCompare):
 * - "budgets": [category, limit in cents] of source.budgets, by category;
 * - "goals": [name, targetCents, targetDate (may be null)] of source.goals, by name;
 * - "rules": [cleanMerchant(merchant), category] of source.rules, by the stored merchant key.
 * A record with a key such as "constructor" is an ordinary entry. No entries: [].
 */
function planRows(source: ExportSource, dataSet: "budgets" | "goals" | "rules"): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END plan-rows

// FACTORY:BEGIN export-table
/**
 * The table of one data set: tableOf(dataSet, rows), with rows from transactionRows
 * ("transactions"), accountRows ("accounts"), debtRows ("debts"), cashFlowRows ("cash-flow"),
 * spendingRows ("spending") or planRows ("budgets", "goals", "rules"). No data gives the columns
 * and no rows. Changes none of its inputs.
 */
export function exportTable(source: ExportSource, dataSet: ExportDataSet): Table {
  throw new Error("not implemented");
}
// FACTORY:END export-table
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

The functions are short: write them directly, without long planning.
