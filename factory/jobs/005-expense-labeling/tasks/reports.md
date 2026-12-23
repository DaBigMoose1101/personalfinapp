target: packages/shared/src/reports.ts
markers: spending-by-month

## Functions
```ts
/**
 * Spending by category for each month, matching what the agent sees. One item per item of
 * monthlyCashFlow(data.accounts, data.transactions, data.labels), in that order (newest first,
 * months with nothing included). For each month: report = moneyFlowReport(data, { from: month +
 * "-01", to: month + "-31", groupBy: "category", limit: 100 }); the item is
 * { month, total: report.totals.out, groups: report.goesTo.groups }. No data gives [].
 * Changes none of its inputs.
 */
export function spendingByMonth(data: DataSet): MonthlySpending[] {
  throw new Error("not implemented");
}
// ```

## Context
monthlyCashFlow (packages/shared/src/cash-flow.ts), moneyFlowReport (earlier in this file), MoneyFlowInput (packages/shared/src/agent-inputs.ts: { from?, to?, groupBy, limit }).

## Tests
describe("spendingByMonth") at the end of packages/shared/src/reports.test.ts; packages/server/src/spending-sample.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

