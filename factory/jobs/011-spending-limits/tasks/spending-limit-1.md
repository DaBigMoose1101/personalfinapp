target: packages/shared/src/spending-limit.ts
markers: main-income, savings-data, limit-items

## Functions
```ts
// FACTORY:BEGIN main-income
/**
 * The income that sets the pay period: of the items with direction "in", the one with the largest
 * amountCents; a tie goes to the earlier nextDate, then the smaller name (plain <, not
 * localeCompare). null if there is no "in" item. `found` may be in any order and is not changed.
 */
function mainIncome(found: DetectedItem[]): DetectedItem | null {
  throw new Error("not implemented");
}
// FACTORY:END main-income
// FACTORY:BEGIN savings-data
/**
 * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
 * where `transactions` is a new array keeping, in order, only those of data.transactions that have
 * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
 * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
 * safe). Changes none of its inputs.
 */
function savingsData(data: DataSet): DataSet {
  throw new Error("not implemented");
}
// FACTORY:END savings-data
// FACTORY:BEGIN limit-items
/**
 * Everything counted this pay period. `found` are the recurring items of all the data, `saved`
 * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
 * item of `found` it is "income" if direction is "in", "debt" if direction is "out" and category is
 * "loan_payment", and "bill" for any other "out". Each item gives, with its name and kind:
 * - one entry with expected false per transaction of data.transactions whose id is in item.ids
 *   and whose date is from periodStart to asOf, both included: that transaction's date and
 *   Math.abs(amountCents) (not the item's usual amount);
 * - one entry with expected true per date of recurringDates(item, asOf, the day before
 *   nextPayday), with the item's amountCents. (recurringDates is empty if that day is not after
 *   asOf.)
 * Each entry has exactly the keys date, name, kind, amountCents, expected. Sorted by date, then
 * kind (KIND_ORDER), then name (plain <), then amountCents ascending. Changes none of its inputs.
 */
function limitItems(
  data: DataSet,
  found: DetectedItem[],
  saved: DetectedItem[],
  periodStart: string,
  asOf: string,
  nextPayday: string,
): LimitItem[] {
  throw new Error("not implemented");
}
// FACTORY:END limit-items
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
