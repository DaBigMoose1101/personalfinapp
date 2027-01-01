target: packages/shared/src/reports.ts
markers: weekly-budget-report

## Functions
```ts
// FACTORY:BEGIN weekly-budget-report
/**
 * weeklyBudget(data, today) for the agent: exactly the keys { month, firstDate, lastDate,
 * newestDate, spent, budget }, in that order, where spent is formatCents(spentCents). budget is
 * null when weeklyBudget's is, else exactly { leftAtStart: formatCents(leftAtStartCents),
 * daysLeft, days, amount: formatCents(budgetCents), remaining: formatCents(remainingCents),
 * shortfall: formatCents(shortfallCents) }. daysLeft and days stay numbers. No *Cents key and no
 * bank text. Changes none of its inputs; throws nothing.
 */
export function weeklyBudgetReport(data: DataSet, today: string): WeeklyBudgetReport {
  throw new Error("not implemented");
}
// FACTORY:END weekly-budget-report
```

## Context
- `WeeklyBudgetReport` is declared just above the stub. `weeklyBudget` and `formatCents` are already imported.
- `WeeklyBudget` (fields month, firstDate, lastDate, newestDate, spentCents, budget): packages/shared/src/weekly-budget.ts.

## Tests
packages/shared/src/weekly-budget.test.ts: describe "weeklyBudgetReport".

## Constraints
Use only existing imports. No new functions.
