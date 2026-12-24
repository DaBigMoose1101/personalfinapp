target: packages/shared/src/reports.ts
markers: limit-report

## Functions
```ts
// FACTORY:BEGIN limit-report
/**
 * spendingLimit(data) for the agent, with exactly the keys of SpendingLimitReport. asOf is copied.
 * limit is null when spendingLimit's is null. Otherwise month and daysLeft are copied;
 * incomeCents -> income, billsCents -> bills, debtCents -> debt, savingsCents -> savings,
 * spentCents -> spent, leftCents -> left (may be negative), perDayCents -> perDay, perWeekCents ->
 * perWeek and shortfallCents -> shortfall, each as formatCents text. Each item, in order, is
 * { date, kind, amount: formatCents(amountCents), expected, untrusted: { name } }. assumptions is a
 * copy. No *Cents key and no name outside an item's `untrusted`; the limit has no `untrusted` of its
 * own. Changes none of its inputs.
 */
export function spendingLimitReport(data: DataSet): SpendingLimitReport {
  throw new Error("not implemented");
}
// FACTORY:END limit-report
```

## Context
- Type SpendingLimitReport: search "SpendingLimitReport" in packages/shared/src/reports.ts
- forecastReport in the same file is the pattern to follow
- spendingLimit and its types: packages/shared/src/spending-limit.ts (already imported); formatCents is already imported

## Tests
packages/shared/src/spending-limit-report.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions.
