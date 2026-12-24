target: packages/shared/src/debt-payoff.ts
markers: simulate-plan, debt-payoff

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
  const monthsArr: number[] = new Array(ordered.length).fill(0);
  let totalInterest = 0;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    // Step a: check balances and add interest
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        if (balances[i]! > MAX_BALANCE_CENTS) return null;
        const rate = Math.round(ordered[i]!.aprPercent * 1000);
        const interest = Math.floor((balances[i]! * rate + 600_000) / 1_200_000);
        debtInterest[i]! += interest;
        totalInterest += interest;
        balances[i]! += interest;
      }
    }
    // Step b: minimum payments
    let remaining = monthlyCents;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        const pay = Math.min(ordered[i]!.minimumCents, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Step c: extra payments in target order
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0 && remaining > 0) {
        const pay = Math.min(remaining, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Check if all paid off
    let allPaid = true;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        allPaid = false;
        break;
      }
    }
    if (allPaid) break;
  }
  // Check if any debt is still unpaid after MAX_MONTHS
  for (let i = 0; i < ordered.length; i++) {
    if (balances[i]! > 0) return null;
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
```ts
// FACTORY:BEGIN debt-payoff
/**
 * The whole comparison.
 * - asOf: the newest (largest, plain string comparison) transaction date, or null.
 * - debts: listDebts(accounts, liabilities, inputs), all of them.
 * - A debt is included when aprPercent and minimumCents are both not null (0 counts as known).
 * - extraCents: inputs.extraCents. monthlyCents: the sum of the included debts' minimumCents
 *   plus extraCents, or 0 when no debt is included.
 * - highestRate / smallestBalance: simulatePlan(orderDebts(included, <that name>), monthlyCents, asOf).
 * - assumptions: a copy of ASSUMPTIONS (always, also with no debts).
 * Changes no input.
 */
export function debtPayoff(
  accounts: Account[],
  transactions: Transaction[],
  liabilities: Liability[],
  inputs: DebtInputs,
): DebtPayoff {
  const asOf = transactions.length > 0
    ? transactions.reduce((max, t) => (t.date > max ? t.date : max), transactions[0]!.date)
    : null;
  const allDebts = listDebts(accounts, liabilities, inputs);
  const included = allDebts.filter((d) => d.aprPercent !== null && d.minimumCents !== null);
  const extraCents = inputs.extraCents;
  const monthlyCents = included.length > 0
    ? included.reduce((s, d) => s + d.minimumCents!, 0) + extraCents
    : 0;
  return {
    asOf,
    extraCents,
    monthlyCents,
    debts: allDebts,
    highestRate: monthlyCents > 0 ? simulatePlan(orderDebts(included, "highestRate"), monthlyCents, asOf) : null,
    smallestBalance: monthlyCents > 0 ? simulatePlan(orderDebts(included, "smallestBalance"), monthlyCents, asOf) : null,
    assumptions: ASSUMPTIONS.slice(),
  };
}
// FACTORY:END debt-payoff
```

## Output and fixes
```
packages/shared/src/debt-payoff.ts(220,36): error TS2345: Argument of type 'number | undefined' is not assignable to parameter of type 'number'.
  Type 'undefined' is not assignable to type 'number'.
packages/shared/src/debt-payoff.ts(229,5): error TS2322: Type '{ accountId: string; name: string; months: number | undefined; payoffMonth: string | null; interestCents: number | undefined; }[]' is not assignable to type '{ accountId: string; name: string; months: number; payoffMonth: string | null; interestCents: number; }[]'.
  Type '{ accountId: string; name: string; months: number | undefined; payoffMonth: string | null; interestCents: number | undefined; }' is not assignable to type '{ accountId: string; name: string; months: number; payoffMonth: string | null; interestCents: number; }'.
    Types of property 'months' are incompatible.
      Type 'number | undefined' is not assignable to type 'number'.
        Type 'undefined' is not assignable to type 'number'.
packages/shared/src/debt-payoff.ts(266,61): error TS2345: Argument of type 'Debt[]' is not assignable to parameter of type 'KnownDebt[]'.
  Type 'Debt' is not assignable to type 'KnownDebt'.
    Type 'Debt' is not assignable to type '{ aprPercent: number; minimumCents: number; }'.
      Types of property 'aprPercent' are incompatible.
        Type 'number | null' is not assignable to type 'number'.
          Type 'null' is not assignable to type 'number'.
packages/shared/src/debt-payoff.ts(267,65): error TS2345: Argument of type 'Debt[]' is not assignable to parameter of type 'KnownDebt[]'.
  Type 'Debt' is not assignable to type 'KnownDebt'.
    Type 'Debt' is not assignable to type '{ aprPercent: number; minimumCents: number; }'.
      Types of property 'aprPercent' are incompatible.
        Type 'number | null' is not assignable to type 'number'.
          Type 'null' is not assignable to type 'number'.
```
Offending lines:
line 220: payoffMonth: payoffMonth(asOf, monthsArr[i]),
line 229: debts,
line 266: highestRate: monthlyCents > 0 ? simulatePlan(orderDebts(included, "highestRate"), monthlyCents, asOf) : null,
Diagnosis: all tests pass; only types are wrong. noUncheckedIndexedAccess makes monthsArr[i] and debtInterest[i] possibly undefined; `filter` does not narrow Debt[] to KnownDebt[].
Fixes:
1. In simulate-plan write monthsArr[i]! and debtInterest[i]! in every place they are read (lines 220 and in the debts map).
2. In debt-payoff give the filter a type predicate: `.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null)`.

## Context
- Debt, KnownDebt: top of the same file

## Tests
packages/shared/src/debt-payoff.test.ts

## Constraints
No new functions or signature changes. Do not change behaviour.
