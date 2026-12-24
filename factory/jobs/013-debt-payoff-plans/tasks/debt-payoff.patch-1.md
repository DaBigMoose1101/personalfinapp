target: packages/shared/src/debt-payoff.ts
markers: simulate-plan

## Current code
```ts
// FACTORY:BEGIN simulate-plan
/**
 * Pays off `ordered` (already in target order, every owedCents > 0) with `monthlyCents` a month
 * in total, month by month from month 1:
 *   a. for every unpaid debt (balance > 0): if its balance > MAX_BALANCE_CENTS, return null
 *      (check before computing interest). Then add the interest
 *      Math.floor((balance * rate + 600_000) / 1_200_000), where rate = Math.round(aprPercent * 1000);
 *   b. every unpaid debt is paid Math.min(minimumCents, balance);
 *   c. what remains of monthlyCents after step b goes to the unpaid debts in target order, each
 *      Math.min(remaining, balance).
 * A debt's months is the month its balance reaches 0.
 * Returns null if `ordered` is empty or any debt is still unpaid after month MAX_MONTHS (600).
 * Otherwise: months is the largest and firstPaidMonths the smallest of the debts' months;
 * interestCents is all interest added; paidCents is the sum of owedCents plus interestCents;
 * payoffMonth is payoffMonth(asOf, months); debts has one { accountId, name, months,
 * payoffMonth: payoffMonth(asOf, its months), interestCents (its own) } per debt, in the order
 * of `ordered`. Changes no input (keep balances in a separate array). Never throws, also for a
 * huge aprPercent such as 1e9.
 */
export function simulatePlan(ordered: KnownDebt[], monthlyCents: number, asOf: string | null): PayoffPlan | null {
  if (ordered.length === 0) return null;
  const balances = ordered.map((d) => d.owedCents);
  const debtInterest: number[] = new Array(ordered.length).fill(0);
  const monthsArr: number[] = new Array(ordered.length);
  let totalInterest = 0;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    // Step a: check balances and add interest
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i] > 0) {
        if (balances[i] > MAX_BALANCE_CENTS) return null;
        const rate = Math.round(ordered[i].aprPercent * 1000);
        const interest = Math.floor((balances[i] * rate + 600_000) / 1_200_000);
        debtInterest[i] += interest;
        totalInterest += interest;
        balances[i] += interest;
      }
    }
    // Step b: minimum payments
    let remaining = monthlyCents;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i] > 0) {
        const pay = Math.min(ordered[i].minimumCents, balances[i]);
        balances[i] -= pay;
        remaining -= pay;
        if (balances[i] <= 0) {
          balances[i] = 0;
          monthsArr[i] = month;
        }
      }
    }
    // Step c: extra payments in target order
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i] > 0 && remaining > 0) {
        const pay = Math.min(remaining, balances[i]);
        balances[i] -= pay;
        remaining -= pay;
        if (balances[i] <= 0) {
          balances[i] = 0;
          monthsArr[i] = month;
        }
      }
    }
    // Check if all paid off
    let allPaid = true;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i] > 0) {
        allPaid = false;
        break;
      }
    }
    if (allPaid) break;
  }
  // Check if any debt is still unpaid after MAX_MONTHS
  for (let i = 0; i < ordered.length; i++) {
    if (balances[i] > 0) return null;
  }
  const months = Math.max(...monthsArr);
  const firstPaidMonths = Math.min(...monthsArr);
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i],
    payoffMonth: payoffMonth(asOf, monthsArr[i]),
    interestCents: debtInterest[i],
  }));
  return {
    months,
    payoffMonth: payoffMonth(asOf, months),
    interestCents: totalInterest,
    paidCents: ordered.reduce((s, d) => s + d.owedCents, 0) + totalInterest,
    firstPaidMonths,
    debts,
  };
}
// FACTORY:END simulate-plan
```

## Output and fixes
`tsc`: debt-payoff.ts: many "error TS2532: Object is possibly 'undefined'" and "TS2345: 'number | undefined' is not assignable to 'number'" on balances[i], ordered[i], debtInterest[i], monthsArr[i]. All tests pass; only the types are wrong.
Fixes:
1. With noUncheckedIndexedAccess every index access may be undefined. Use `!` (ordered[i]!, balances[i]!, debtInterest[i]! += interest, monthsArr[i]!) or restructure so no index access is untyped. Do not change the arithmetic or the order of the steps.

## Context
- KnownDebt, PayoffPlan: top of the same file

## Tests
packages/shared/src/debt-payoff.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Keep behaviour otherwise unchanged. tsconfig has noUncheckedIndexedAccess.
