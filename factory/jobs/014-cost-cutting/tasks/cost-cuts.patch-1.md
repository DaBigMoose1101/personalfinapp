target: packages/shared/src/cost-cuts.ts
markers: full-months, category-cuts, unlabeled-average

## Functions
Current code, with errors to fix:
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
  if (transactions.length === 0) return [];

  // Find the earliest transaction month
  let earliestMonth = "";
  for (const tx of transactions) {
    const m = tx.date.slice(0, 7);
    if (earliestMonth === "" || m < earliestMonth) {
      earliestMonth = m;
    }
  }

  const asOfMonth = asOf.slice(0, 7);

  // Generate all months strictly after earliestMonth and strictly before asOfMonth
  const months: string[] = [];
  let [year, month] = asOfMonth.split("-").map(Number);

  // Walk backwards from asOf-1
  while (true) {
    month--;
    if (month === 0) {
      month = 12;
      year--;
    }
    const current = `${year}-${String(month).padStart(2, "0")}`;
    if (current <= earliestMonth) break;
    months.unshift(current);
  }

  // Keep only the newest MAX_MONTHS
  if (months.length > MAX_MONTHS) {
    months.splice(0, months.length - MAX_MONTHS);
  }

  // Fewer than MIN_MONTHS means empty
  if (months.length < MIN_MONTHS) return [];

  return months;
}
// FACTORY:END full-months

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
  if (months.length === 0) return [];

  const cuts: CostCut[] = [];
  for (const category of COMPARED) {
    // Compute current = average over all months
    let total = 0;
    for (const s of sums) {
      total += s.get(category) ?? 0;
    }
    const current = Math.round(total / months.length);

    // Find lowest month's sum (newest on a tie)
    let lowest = Infinity;
    let lowestMonth: string | null = null;
    for (let i = 0; i < months.length; i++) {
      const val = sums[i].get(category) ?? 0;
      if (val < lowest) {
        lowest = val;
        lowestMonth = months[i];
      }
    }

    // Skip if lowest is 0 or less, or saving is below MIN_CATEGORY_SAVING
    if (lowest <= 0) continue;
    const saving = current - lowest;
    if (saving < MIN_CATEGORY_SAVING) continue;

    cuts.push({
      kind: "category",
      category,
      name: null,
      currentCents: current,
      targetCents: lowest,
      savingCents: saving,
      lowestMonth,
    });
  }

  return cuts;
}
// FACTORY:END category-cuts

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
  if (months.length === 0) return 0;

  const monthSet = new Set(months);
  const accountTypes = new Map<string, string>();
  for (const acc of data.accounts) {
    accountTypes.set(acc.id, acc.type);
  }

  let sum = 0;
  for (const tx of data.transactions) {
    // Check if month is in months
    if (!monthSet.has(tx.date.slice(0, 7))) continue;

    // Check if unlabeled
    if (Object.hasOwn(data.labels, tx.id)) continue;

    // Get account type
    const accountType = accountTypes.get(tx.accountId);

    // Sum outCents
    const flow = flowOf(accountType, tx.amountCents, null);
    sum += flow.outCents;
  }

  const avg = Math.round(sum / months.length);
  return avg < 0 ? 0 : avg;
}
// FACTORY:END unlabeled-average

```

## Type check output (tsc)
```
cost-cuts.ts(103,5): error TS18048: 'month' is possibly 'undefined'.
cost-cuts.ts(106,7): error TS18048: 'year' is possibly 'undefined'.
cost-cuts.ts(180,19): error TS2532: Object is possibly 'undefined'.   (sums[i].get)
cost-cuts.ts(183,9): error TS2322: Type 'string | undefined' is not assignable to type 'string | null'.   (months[i])
cost-cuts.ts(269,25): error TS2345: 'string' is not assignable to the account type union   (flowOf(accountType, ...))
```
All tests pass; only types are wrong.

## Fixes
1. full-months: type year and month as numbers, e.g. use `Number(asOf.slice(0, 4))` and `Number(asOf.slice(5, 7))`.
2. full-months: remove the dead second `months.length === 0` return.
3. category-cuts: use `sums[i]!` and `months[i]!`.
4. unlabeled-average: the account type map must keep the Account type union, e.g. `new Map(data.accounts.map((a) => [a.id, a.type]))` with no `string` annotation.

## Context
`flowOf(accountType: Account["type"] | undefined, amountCents, category)`; DataSet in packages/shared/src/reports.ts.

## Tests
packages/shared/src/cost-cuts.test.ts

## Constraints
Only existing imports and no new top-level functions. Keep behaviour that already passes; change only what is listed. TypeScript has noUncheckedIndexedAccess: an indexed array element or destructured element is `T | undefined`.
