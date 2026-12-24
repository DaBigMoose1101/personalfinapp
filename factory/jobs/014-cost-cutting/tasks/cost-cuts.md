target: packages/shared/src/cost-cuts.ts
markers: full-months, subscription-cuts, category-cuts, fee-cuts, unlabeled-average, sort-cuts, cost-cuts

## Functions
```ts

// FACTORY:BEGIN full-months
/**
 * The full calendar months to compare, as "YYYY-MM" strings, oldest first. They are every calendar
 * month strictly after the month of the earliest transaction date and strictly before the month of
 * `asOf` (a "YYYY-MM-DD" date, not before any transaction), months without transactions included,
 * across year ends ("2025-12" is followed by "2026-01"). Only the newest MAX_MONTHS are kept. If
 * fewer than MIN_MONTHS are left, or there are no transactions, the result is []. `transactions`
 * may be in any order and is not changed. Plain string or integer month arithmetic; no local time.
 */
export function fullMonths(transactions: Transaction[], asOf: string): string[] {
  throw new Error("not implemented");
}
// FACTORY:END full-months


// FACTORY:BEGIN subscription-cuts
/**
 * One cut per item of `items` (from detectItems) with direction "out" and category
 * "subscriptions", in the items' order; every other item is left out. Each cut is
 * { kind: "subscription", category: "subscriptions", name: item.name, currentCents:
 * monthlyAmount(item.amountCents, item.every), targetCents: 0, savingCents: the same as
 * currentCents, lowestMonth: null }, with exactly those keys. Changes none of its input.
 */
export function subscriptionCuts(items: DetectedItem[]): CostCut[] {
  throw new Error("not implemented");
}
// FACTORY:END subscription-cuts


// FACTORY:BEGIN category-cuts
/**
 * The cuts for the COMPARED categories. `months` are "YYYY-MM" strings, oldest first (0, 2 or 3 of
 * them), and `sums[i]` is what was spent per category in months[i] (from spentByCategory); a
 * category absent from a map counts as 0. Empty `months` gives []. For each compared category:
 * current = Math.round(total over the months / months.length); target = the lowest month's sum,
 * and lowestMonth = that month, the NEWEST one on a tie. The category is left out if the lowest
 * sum is 0 or less, or current - target is below MIN_CATEGORY_SAVING (a saving of exactly
 * MIN_CATEGORY_SAVING is kept). Each cut is { kind: "category", category, name: null,
 * currentCents: current, targetCents: target, savingCents: current - target, lowestMonth }.
 * No other category is ever listed. Changes none of its inputs.
 */
export function categoryCuts(months: string[], sums: Map<string, number>[]): CostCut[] {
  throw new Error("not implemented");
}
// FACTORY:END category-cuts


// FACTORY:BEGIN fee-cuts
/**
 * At most one cut, for the category "fees". `sums` holds one map per compared month (from
 * spentByCategory); "fees" absent counts as 0. Empty `sums` gives []. average =
 * Math.round(total of "fees" / sums.length); if it is 0 or less, []. Otherwise
 * [{ kind: "fees", category: "fees", name: null, currentCents: average, targetCents: 0,
 * savingCents: average, lowestMonth: null }]. There is no minimum saving. Changes no input.
 */
export function feeCuts(sums: Map<string, number>[]): CostCut[] {
  throw new Error("not implemented");
}
// FACTORY:END fee-cuts


// FACTORY:BEGIN unlabeled-average
/**
 * Average unlabeled spending a month over `months` ("YYYY-MM"). Sums
 * flowOf(account type, amountCents, null).outCents over the transactions of data.transactions
 * whose month (first 7 characters of date) is in `months` and that have no label. A transaction
 * has a label only if Object.hasOwn(data.labels, tx.id), so an unlabeled id such as "constructor"
 * counts as unlabeled. The account type is that of the account whose id is tx.accountId, undefined
 * if none. Returns Math.round(sum / months.length); 0 if that is negative (refunds) or `months` is
 * empty. Never -0. Changes none of its input.
 */
export function unlabeledAverage(data: DataSet, months: string[]): number {
  throw new Error("not implemented");
}
// FACTORY:END unlabeled-average


// FACTORY:BEGIN sort-cuts
/**
 * A new array with the cuts sorted by savingCents descending, then kind, then category, then
 * (name ?? "") ascending. Strings are compared with plain < (never localeCompare). The input array
 * is not changed.
 */
export function sortCuts(cuts: CostCut[]): CostCut[] {
  throw new Error("not implemented");
}
// FACTORY:END sort-cuts


// FACTORY:BEGIN cost-cuts
/**
 * Every cut found in `data` (data.labels holds effective labels). The result has exactly the keys
 * of CostCuts.
 * - asOf: the newest transaction date (transactions may be in any order). No transactions:
 *   { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }.
 * - months: fullMonths(data.transactions, asOf).
 * - subscriptions (listed even when months is empty): the items of detectItems(data, asOf) with
 *   direction "out" and category "subscriptions", turned into cuts by subscriptionCuts.
 * - then, for categories and fees only, leave out every transaction whose id is in the `ids` of
 *   one of those subscription items (so nothing counts twice), and take one
 *   spentByCategory(thatData, month) per month of `months`; pass them to categoryCuts and feeCuts.
 * - cuts: sortCuts of all three lists together. totalCents: the sum of their savingCents.
 * - unlabeledCents: unlabeledAverage(data, months), on the full data.
 * - assumptions: a new copy of ASSUMPTIONS.
 * Changes none of its inputs.
 */
export function costCuts(data: DataSet): CostCuts {
  throw new Error("not implemented");
}
// FACTORY:END cost-cuts

```

## Context
- Types CostCut and CostCuts and the constants COMPARED, MIN_CATEGORY_SAVING, MAX_MONTHS, MIN_MONTHS, ASSUMPTIONS are at the top of the target file.
- `detectItems(data, asOf): DetectedItem[]` is at packages/shared/src/forecast.ts, near line 565; DetectedItem has name, direction ("in"|"out"), category, every, amountCents, ids.
- `spentByCategory(data, month): Map<string, number>` is in packages/shared/src/plans.ts.
- `flowOf(accountType, amountCents, category): { inCents, outCents }` is in packages/shared/src/cash-flow.ts.
- `DataSet = { accounts, transactions, labels }` is in packages/shared/src/reports.ts.

## Tests
packages/shared/src/cost-cuts.test.ts (a describe block per function); fixtures in packages/shared/src/cost-cuts-fixtures.ts.

## Constraints
Only the imports already at the top of the file. No new top-level functions (local arrow helpers inside a body are fine). Integer cents, never -0. Never change inputs. No clock, no localeCompare.
