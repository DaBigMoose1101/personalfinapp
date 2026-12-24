target: packages/shared/src/spending-limit.ts
markers: later-bills, limit-assumptions, spending-limit

## Functions
```ts
// FACTORY:BEGIN later-bills
/**
 * The bills and loan payments due in the 7 days from the next payday: the sum of amountCents over
 * every date of recurringDates(item, asOf, the date 6 days after nextPayday) that is on or after
 * nextPayday, for each item of `found` with direction "out". 0 if there are none. Never -0.
 */
function laterBillsCents(found: DetectedItem[], asOf: string, nextPayday: string): number {
  throw new Error("not implemented");
}
// FACTORY:END later-bills
// FACTORY:BEGIN limit-assumptions
/**
 * The assumptions as sentences, in this order, amounts from formatCents:
 * 1. "Counts only recurring income, not gifts, bonuses from others or tax refunds."
 * 2. "Expects bills and income still to come at their usual amounts."
 * 3. "Counts card purchases on the day they are made, so card payments aren't taken off."
 * 4. Only if the balanceCents of the "credit" accounts sum to less than 0:
 *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus
 *    that sum; loan accounts don't count)
 * 5. "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside."
 * 6. Only if laterCents > 0: `Doesn't set money aside for $L in bills and loan payments due in the
 *    7 days from your next payday.` (L is laterCents)
 * 7. "Doesn't look at your account balances."
 * formatCents already includes the "$".
 */
function limitAssumptions(data: DataSet, laterCents: number): string[] {
  throw new Error("not implemented");
}
// FACTORY:END limit-assumptions
// FACTORY:BEGIN spending-limit
/**
 * The spending limit. data.labels holds effective labels. Changes none of its inputs.
 * 1. asOf is the newest transaction date (never the clock). No transactions:
 *    { asOf: null, limit: null }.
 * 2. found = detectItems(data, asOf); income = mainIncome(found). If null: { asOf, limit: null }.
 * 3. payer = income.name, periodStart = income.lastDate, nextPayday = income.nextDate,
 *    daysLeft = dayNumber(nextPayday) - dayNumber(asOf). The period is periodStart to the day
 *    before nextPayday, both included.
 * 4. saved = detectItems(savingsData(data), asOf).
 * 5. items = limitItems(data, found, saved, periodStart, asOf, nextPayday).
 * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by
 *    kind ("income", "bill", "debt", "savings"). spentCents = otherSpending(data, a Set of the ids
 *    of all items of found, periodStart, asOf).
 *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.
 * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
 *    perWeekCents = perDayCents * Math.min(7, daysLeft);
 *    shortfallCents = Math.max(0, -leftCents).
 * 8. assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday)).
 * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the
 * keys of SpendingLimit.
 */
export function spendingLimit(data: DataSet): SpendingLimitResult {
  throw new Error("not implemented");
}
// FACTORY:END spending-limit
```

## Context
- Everything you need is here; do not read the test file or the whole of forecast.ts.
- DetectedItem has: name: string, direction: "in"|"out", category: string|null, amountCents (positive), lastDate, nextDate (YYYY-MM-DD), ids: string[], every, days.
- detectItems(data: DataSet, asOf: string): DetectedItem[]; otherSpending(data, recurringIds: Set<string>, firstDate, asOf): number; recurringDates(item: DetectedItem, asOf, until): string[] (dates after asOf up to until); dayNumber(date): number; dayDate(number): string
- DataSet = { accounts: {id, type: "checking"|"savings"|"credit"|"loan", balanceCents}[], transactions: {id, accountId, date, amountCents}[], labels: Record<string, {category: string}> }
- formatCents(cents) gives "$1.00"

## Tests
packages/shared/src/spending-limit.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Integer cents, never -0. Never change an input. Plain < comparisons, never localeCompare.
