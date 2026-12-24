target: packages/shared/src/spending-limit.ts
markers: limit-items, spending-limit

## Functions
```ts
// FACTORY:BEGIN limit-items
/**
 * Everything counted this calendar month. `periodStart` is the first day of the month and
 * `periodEnd` its last day, INCLUDED. `found` are the recurring items of all the data, `saved`
 * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
 * item of `found` it is "income" if direction is "in", "debt" if direction is "out" and category is
 * "loan_payment", and "bill" for any other "out". Each item gives, with its name and kind:
 * - one entry with expected false per transaction of data.transactions whose id is in item.ids
 *   and whose date is from periodStart to asOf, both included: that transaction's date and
 *   Math.abs(amountCents) (not the item's usual amount);
 * - one entry with expected true per date of recurringDates(item, asOf, periodEnd), with the
 *   item's amountCents. (recurringDates is empty if periodEnd is not after asOf.)
 * Each entry has exactly the keys date, name, kind, amountCents, expected. Sorted by date, then
 * kind (KIND_ORDER), then name (plain <), then amountCents ascending. Changes none of its inputs.
 */
function limitItems(
  data: DataSet,
  found: DetectedItem[],
  saved: DetectedItem[],
  periodStart: string,
  asOf: string,
  periodEnd: string,
): LimitItem[] {
  const items: LimitItem[] = [];

  const seenIds = new Set<string>();
  for (const item of found) {
    for (const id of item.ids) {
      seenIds.add(id);
    }
  }
  for (const item of saved) {
    for (const id of item.ids) {
      seenIds.add(id);
    }
  }

  // Process found items
  for (const item of found) {
    const kind: LimitItem["kind"] =
      item.direction === "in"
        ? "income"
        : item.category === "loan_payment"
          ? "debt"
          : "bill";

    // Transactions from periodStart to asOf
    for (const tx of data.transactions) {
      if (seenIds.has(tx.id) && tx.date >= periodStart && tx.date <= asOf) {
        items.push({
          date: tx.date,
          name: item.name,
          kind,
          amountCents: Math.abs(tx.amountCents),
          expected: false,
        });
      }
    }

    // Recurring dates from asOf to periodEnd
    const recurring = recurringDates(item, asOf, periodEnd);
    for (const date of recurring) {
      items.push({
        date,
        name: item.name,
        kind,
        amountCents: item.amountCents,
        expected: true,
      });
    }
  }

  // Process saved items (savings)
  for (const item of saved) {
    // Transactions from periodStart to asOf
    for (const tx of data.transactions) {
      if (seenIds.has(tx.id) && tx.date >= periodStart && tx.date <= asOf) {
        items.push({
          date: tx.date,
          name: item.name,
          kind: "savings",
          amountCents: Math.abs(tx.amountCents),
          expected: false,
        });
      }
    }

    // Recurring dates from asOf to periodEnd
    const recurring = recurringDates(item, asOf, periodEnd);
    for (const date of recurring) {
      items.push({
        date,
        name: item.name,
        kind: "savings",
        amountCents: item.amountCents,
        expected: true,
      });
    }
  }

  // Sort by date, then kind (KIND_ORDER), then name (plain <), then amountCents ascending
  items.sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    const ka = KIND_ORDER[a.kind];
    const kb = KIND_ORDER[b.kind];
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return a.amountCents - b.amountCents;
  });

  return items;
}
// FACTORY:END limit-items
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
  // Step 1: No transactions
  if (data.transactions.length === 0) {
    return { asOf: null, limit: null };
  }

  // asOf is the newest transaction date
  const asOf = data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0].date);

  // Step 2: detectItems, check for "in" direction
  const found = detectItems(data, asOf);
  const hasIncome = found.some(item => item.direction === "in");
  if (!hasIncome) {
    return { asOf, limit: null };
  }

  // Step 3
  const { first, last } = monthBounds(asOf);
  const month = asOf.slice(0, 7);
  const daysLeft = dayNumber(last) - dayNumber(asOf) + 1;

  // Step 4
  const saved = detectItems(savingsData(data), asOf);

  // Step 5
  const items = limitItems(data, found, saved, first, asOf, last);

  // Step 6
  const incomeCents = items.filter(i => i.kind === "income").reduce((s, i) => s + i.amountCents, 0);
  const billsCents = items.filter(i => i.kind === "bill").reduce((s, i) => s + i.amountCents, 0);
  const debtCents = items.filter(i => i.kind === "debt").reduce((s, i) => s + i.amountCents, 0);
  const savingsCents = items.filter(i => i.kind === "savings").reduce((s, i) => s + i.amountCents, 0);

  // spentCents = otherSpending(data, a Set of the ids of all items of found, first, asOf)
  const ids = new Set<string>();
  for (const item of found) {
    for (const id of item.ids) {
      ids.add(id);
    }
  }
  const spentCents = otherSpending(data, ids, first, asOf);

  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;

  // Step 7
  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
  const perWeekCents = perDayCents * Math.min(7, daysLeft);
  const shortfallCents = Math.max(0, -leftCents);

  // Step 8
  const nextMonthStart = dayDate(dayNumber(last) + 1);
  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart));

  // Ensure no -0
  const noNegZero = (n: number) => n === 0 ? 0 : n;

  return {
    asOf,
    limit: {
      month,
      daysLeft,
      incomeCents: noNegZero(incomeCents),
      billsCents: noNegZero(billsCents),
      debtCents: noNegZero(debtCents),
      savingsCents: noNegZero(savingsCents),
      spentCents: noNegZero(spentCents),
      leftCents,
      perDayCents,
      perWeekCents,
      shortfallCents,
      items,
      assumptions,
    },
  };
}
// FACTORY:END spending-limit
```

## Errors
- Test "uses a paid bill's actual amount...": expected billsCents rows for "Gym" once, got a "Gym" row for every recurring transaction (billsCents 1042000, expected 122000).
- tsc: spending-limit.ts(302,87): error TS2532: Object is possibly 'undefined' (data.transactions[0].date).

## Diagnosis and fixes
1. limit-items filters transactions with `seenIds` (ids of ALL items), so every item gets every recurring transaction. For each item, use only that item's own ids: `item.ids.includes(tx.id)`. Delete seenIds.
2. In spending-limit, write `data.transactions[0]!.date`. Change nothing else.

## Context
- DetectedItem has `ids: string[]`: packages/shared/src/forecast.ts

## Tests
packages/shared/src/spending-limit.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input.
