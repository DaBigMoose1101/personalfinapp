target: packages/shared/src/weekly-budget.ts
markers: week-dates, weekly-budget

## Functions
```ts
// FACTORY:BEGIN week-dates
/**
 * The days of today's calendar week (Monday to Sunday) that lie in today's month. `today` is a
 * valid "YYYY-MM-DD" date. With { first, last } = monthBounds(today) and n = dayNumber(today),
 * Monday is the day n - ((n + 3) % 7) and Sunday is Monday + 6 (day numbers; turn them into dates
 * with dayDate). firstDate is the later of Monday and `first`; lastDate is the earlier of Sunday
 * and `last`. "2026-12-31" (a Thursday) gives { firstDate: "2026-12-28", lastDate: "2026-12-31" };
 * "2026-03-01" (a Sunday) gives "2026-03-01" for both. Never reads the clock; throws nothing.
 */
export function weekDates(today: string): { firstDate: string; lastDate: string } {
  throw new Error("not implemented");
}
// FACTORY:END week-dates
// FACTORY:BEGIN weekly-budget
/**
 * The budget for the days of weekDates(today). data.labels holds effective labels. `today` is a
 * valid "YYYY-MM-DD" date. Changes none of its inputs; never reads the clock; throws nothing; no
 * number is -0.
 * 1. { firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today);
 *    month = today.slice(0, 7).
 * 2. newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate,
 *    newestDate: null, spentCents: 0, budget: null }.
 * 3. found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a
 *    paycheck look ended). ids = a Set of all ids of all items of found.
 *    spentCents = otherSpending(data, ids, firstDate, lastDate).
 *    No item of found with direction "in": budget is null.
 * 4. saved = detectItems(savingsData(data), newestDate).
 *    items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items
 *    with date >= first and date <= last (when the newest data is from another month, limitItems
 *    also returns dates outside this one).
 *    committed = the sum of amountCents of kind "income" minus the sums of kinds "bill", "debt"
 *    and "savings".
 * 5. leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids,
 *    first, the day before firstDate)).
 * 6. days = dayNumber(lastDate) - dayNumber(firstDate) + 1;
 *    daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;
 *    budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days;
 *    remainingCents = budgetCents - spentCents.
 * 7. shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last))).
 */
export function weeklyBudget(data: DataSet, today: string): WeeklyBudget {
  throw new Error("not implemented");
}
// FACTORY:END weekly-budget
```

## Context
- The WeeklyBudget type and the imports are already at the top of the target file.
- `dayNumber(date: string): number`, `dayDate(n: number): string`, `detectItems(data, asOf)` returning `DetectedItem[]`
  (each has `ids: string[]`, `direction: "in" | "out"`), and `otherSpending(data, ids: Set<string>, from, to)` (both dates
  included, returns cents >= 0): packages/shared/src/forecast.ts.
- `monthBounds(date)`, `savingsData(data)`, `limitItems(data, found, saved, periodStart, asOf, periodEnd)` returning
  `{ date, name, kind: "income"|"bill"|"debt"|"savings", amountCents, expected }[]`: packages/shared/src/spending-limit.ts.
  `spendingLimit` in that file shows the same steps for a month.
- `DataSet` is { accounts, transactions, labels }; a transaction has `date` "YYYY-MM-DD".

## Tests
packages/shared/src/weekly-budget.test.ts: describe "weekDates (AC5)" and describe "weeklyBudget".

## Constraints
Use only the imports already in the file. No new functions at top level, no clock (no `new Date()`), don't copy the
helpers. Don't change the input data.
