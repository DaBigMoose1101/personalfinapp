target: packages/shared/src/spending-limit.ts
markers: limit-assumptions, spending-limit

## Functions
```ts
// FACTORY:BEGIN limit-assumptions
/**
 * The assumptions as sentences, in this order, amounts from formatCents (which includes the "$"):
 * 1. "Counts only recurring income, not gifts, bonuses from others or tax refunds."
 * 2. "Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet."
 * 3. "Counts card purchases on the day they are made, so card payments aren't taken off."
 * 4. Only if the balanceCents of the "credit" accounts sum to less than 0:
 *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus
 *    that sum; loan accounts don't count)
 * 5. "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside."
 * 6. "Bills that come less than once a month, such as yearly insurance, count only once they are paid."
 * 7. Only if laterCents > 0: `Leaves $L in bills and loan payments due in the first 7 days of next
 *    month to next month's limit.` (L is laterCents; the sentence is one line, single spaces)
 * 8. "Doesn't look at your account balances."
 */
function limitAssumptions(data: DataSet, laterCents: number): string[] {
  throw new Error("not implemented");
}
// FACTORY:END limit-assumptions
```
```ts
// FACTORY:BEGIN spending-limit
/**
 * The spending limit for the calendar month of asOf. data.labels holds effective labels. Changes
 * none of its inputs; never reads the clock; throws nothing.
 * 1. asOf is the newest transaction date. No transactions: { asOf: null, limit: null }.
 * 2. found = detectItems(data, asOf). No item with direction "in": { asOf, limit: null }.
 * 3. { first, last } = monthBounds(asOf); month = asOf.slice(0, 7);
 *    daysLeft = dayNumber(last) - dayNumber(asOf) + 1.
 * 4. saved = detectItems(savingsData(data), asOf).
 * 5. items = limitItems(data, found, saved, first, asOf, last).
 * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by
 *    kind ("income", "bill", "debt", "savings"). spentCents = otherSpending(data, a Set of the ids
 *    of all items of found, first, asOf).
 *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.
 * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
 *    perWeekCents = perDayCents * Math.min(7, daysLeft);
 *    shortfallCents = Math.max(0, -leftCents).
 * 8. nextMonthStart = the day after `last` (dayDate(dayNumber(last) + 1));
 *    assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart)).
 * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the
 * keys of SpendingLimit, month first.
 */
export function spendingLimit(data: DataSet): SpendingLimitResult {
  throw new Error("not implemented");
}
// FACTORY:END spending-limit
```

## Context
- Types LimitItem, SpendingLimit, SpendingLimitResult, KIND_ORDER and savingsData: top of packages/shared/src/spending-limit.ts
- dayNumber(date) (days since epoch), dayDate(number) ("YYYY-MM-DD"), detectItems(data, asOf), otherSpending(data, ids, from, to), recurringDates(item, asOf, until), type DetectedItem: exported by packages/shared/src/forecast.ts (already imported)
- formatCents(cents): packages/shared/src/money.ts (already imported)

## Tests
packages/shared/src/spending-limit.test.ts (all functions, through spendingLimit)

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions.
- monthBounds, savingsData, limitItems and laterBillsCents are already written in the same file: call them, no need to study them. Read only the files you need and write early.
