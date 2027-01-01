target: packages/shared/src/charts.ts
markers: allowed-shows, allowed-chart-types, show-key, chart-data-set

## Functions
```ts
// FACTORY:BEGIN allowed-shows
/**
 * The `show` values a chart grouped this way may have, as a new array of new arrays:
 * - "month": ["in"], ["out"], ["net"], ["in","out"], ["in","net"], ["out","net"],
 *   ["in","out","net"], in that order;
 * - "category": ["out"] only;
 * - "merchant": ["in"], ["out"].
 */
export function allowedShows(groupBy: GroupBy): Show[] {
  throw new Error("not implemented");
}
// FACTORY:END allowed-shows
// FACTORY:BEGIN allowed-chart-types
/** The chart types for this grouping, as a new array: "month" gives ["bar","line"]; the others ["bar"]. */
export function allowedChartTypes(groupBy: GroupBy): ChartSpec["type"][] {
  throw new Error("not implemented");
}
// FACTORY:END allowed-chart-types
// FACTORY:BEGIN show-key
/**
 * The values of `show` in the order in, out, net (whatever order they are given in), joined with
 * ",": ["net","in"] gives "in,net". Does not change `show`.
 */
export function showKey(show: Show): string {
  throw new Error("not implemented");
}
// FACTORY:END show-key
// FACTORY:BEGIN chart-data-set
/**
 * What chartData needs, built from the overview's data, which already holds each transaction's
 * effective category. Returns { accounts, transactions, labels }: accounts and transactions are
 * the given arrays, and labels is { [tx.id]: { category: tx.category, setBy: "user" } } for the
 * transactions whose category is not null (the others have no entry). Build labels with
 * Object.fromEntries, so an id such as "__proto__" becomes an own property. `setBy` is a
 * placeholder that charts never read. Changes none of its inputs.
 */
export function chartDataSet(accounts: Account[], transactions: OverviewTransaction[]): DataSet {
  throw new Error("not implemented");
}
// FACTORY:END chart-data-set
```

## Context
ChartSpec is in packages/shared/src/schemas.ts (around line 105-165); DataSet in packages/shared/src/reports.ts; OverviewTransaction in packages/shared/src/overview.ts. Show and GroupBy are type aliases declared above the stubs.

## Tests
packages/shared/src/chart-choices.test.ts: describe blocks named after each id.

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine. This file must not import zod at run time.
