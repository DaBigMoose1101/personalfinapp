target: packages/shared/src/reports.ts
markers: debt-payoff-report

## Current code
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
  const debts = payoff.debts.map((d) => ({
    accountId: d.accountId,
    owed: formatCents(d.owedCents),
    aprPercent: d.aprPercent,
    minimumPayment: d.minimumCents === null ? null : formatCents(d.minimumCents),
    included: d.aprPercent !== null && d.minimumCents !== null,
    untrusted: { name: d.name },
  }));

  const highestRate = debtPlanReport(payoff.highestRate);
  const smallestBalance = debtPlanReport(payoff.smallestBalance);

  const interestSaved = (highestRate !== null && smallestBalance !== null)
    ? formatCents(smallestBalance.interestCents - highestRate.interestCents)
    : null;

  return {
    asOf: payoff.asOf,
    extraPayment: formatCents(payoff.extraCents),
    monthlyPayment: formatCents(payoff.monthlyCents),
    debts,
    highestRate,
    smallestBalance,
    interestSaved,
    assumptions: [...payoff.assumptions],
  };
}
// FACTORY:END debt-payoff-report
```

## Output and fixes
`npm test`: reports.ts(729): error TS2339: Property 'interestCents' does not exist on type 'DebtPlanReport'. At run time: RangeError: cents must be a whole number.
Diagnosis: highestRate and smallestBalance are the formatted reports, which have no interestCents.
Fixes:
1. Compute interestSaved from payoff.smallestBalance.interestCents - payoff.highestRate.interestCents, when both payoff plans are not null; else null.

## Context
- DebtPayoff, PayoffPlan: packages/shared/src/debt-payoff.ts

## Tests
packages/shared/src/debt-report.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Keep behaviour otherwise unchanged. tsconfig has noUncheckedIndexedAccess.
