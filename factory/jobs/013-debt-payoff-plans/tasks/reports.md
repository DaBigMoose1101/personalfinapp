target: packages/shared/src/reports.ts
markers: debt-plan-report, debt-payoff-report

## Functions
```ts
// FACTORY:BEGIN debt-plan-report
/**
 * One plan for the agent, or null for null. Exactly these keys, in this order: months,
 * payoffMonth, interest (formatCents(interestCents)), paid (formatCents(paidCents)),
 * firstPaidMonths, debts: each, in order, { accountId, months, payoffMonth, interest:
 * formatCents(interestCents), untrusted: { name } }. Changes no input.
 */
function debtPlanReport(plan: PayoffPlan | null): DebtPlanReport | null {
  throw new Error("not implemented");
}
// FACTORY:END debt-plan-report
```
```ts
// FACTORY:BEGIN debt-payoff-report
/**
 * The comparison for the agent, with exactly the keys of DebtPayoffReport, in that order. asOf is
 * copied; extraPayment and monthlyPayment are formatCents of extraCents and monthlyCents. Each
 * debt, in order, is { accountId, owed: formatCents(owedCents), aprPercent, minimumPayment:
 * formatCents(minimumCents) or null when unknown, included: aprPercent and minimumCents are both
 * not null (0 counts as known), untrusted: { name } }; no lenderApr/lenderMinimum. highestRate and
 * smallestBalance are debtPlanReport of each plan. interestSaved is formatCents(smallestBalance
 * interestCents - highestRate interestCents) (may be negative or "$0.00"), null if either plan is
 * null. assumptions is a copy. No *Cents key, and no name outside `untrusted`. Changes no input.
 */
export function debtPayoffReport(payoff: DebtPayoff): DebtPayoffReport {
  throw new Error("not implemented");
}
// FACTORY:END debt-payoff-report
```

## Context
- Types DebtPlanReport, DebtPayoffReport: just above the stubs in packages/shared/src/reports.ts
- DebtPayoff, PayoffPlan: packages/shared/src/debt-payoff.ts
- formatCents is already imported

## Tests
packages/shared/src/debt-report.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
