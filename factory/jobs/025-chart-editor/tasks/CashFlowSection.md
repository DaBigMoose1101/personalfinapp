target: packages/web/src/CashFlowSection.tsx
markers: cash-flow-points, cash-flow-chart

## Functions
```ts
// FACTORY:BEGIN cash-flow-points
/**
 * The chart's points from `cashFlow` (newest month first, as given): the newest `months` entries
 * (all of them when `months` is null or there are fewer), returned oldest first, each
 * { name: month, cents: shownCents(show, inCents, outCents) }. Does not change `cashFlow`.
 */
export function cashFlowPoints(
  cashFlow: MonthlyCashFlow[],
  months: number | null,
  show: ChartSpec["show"],
): ChartPoint[] {
  throw new Error("not implemented");
}
// FACTORY:END cash-flow-points
// FACTORY:BEGIN cash-flow-chart
/**
 * The adjustable chart, as a fragment. `cashFlow` is not empty. In order:
 * - <div className="chart-controls"> with
 *   <label>Period <select>: values "3" "Newest 3 months", "6" "Newest 6 months", "12"
 *     "Newest 12 months", "24" "Newest 24 months", "all" "All months"; starts at "12";
 *   <label>Show <select>: one option per allowedShows("month"), value showKey(show), text
 *     SHOW_NAMES[key]; starts at "in,out";
 * - points = cashFlowPoints(cashFlow, months (null for "all"), show);
 * - <p className="note">: "January 2026 to March 2026" (formatMonth of the first and last
 *   point's name), or just "March 2026" for one month (one string);
 * - <div className="table-scroll" tabIndex={0}><Chart title="Chart of money in and out"
 *   type="bar" show points /></div>;
 * - only when show has more than one value, <ul className="legend"> with one
 *   <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order.
 * The two choices are this component's state. No inline styles.
 */
export function CashFlowChart({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END cash-flow-chart
```

## Context
MonthlyCashFlow: packages/shared/src/cash-flow.ts:4. allowedShows, showKey, shownCents, ChartPoint: packages/shared/src/charts.ts. Chart (props title, type, show, points), SERIES_NAMES, SHOW_NAMES: packages/web/src/Chart.tsx. formatMonth is imported from ./format.ts. The legend markup is the same as for month charts in packages/web/src/ChartsSection.tsx (ul.legend). useState is imported.

## Tests
packages/web/src/cash-flow-chart.test.tsx: describe blocks cash-flow-points and cash-flow-chart.

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine. No inline styles (no style attribute). Render names and titles only as React children or attribute values, never HTML.
