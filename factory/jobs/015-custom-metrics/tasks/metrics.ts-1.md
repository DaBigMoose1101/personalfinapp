target: packages/shared/src/metrics.ts
markers: allowed-groupings, format-metric-value, metric-period, metric-contributions, ratio-divisor

## Functions
```ts
// FACTORY:BEGIN allowed-groupings
/**
 * The groupings a metric may use, in this order:
 * "none" always; "month" unless operation is "average" or "change"; "category" only if `of` is
 * "out"; "merchant" only if `of` is "in" or "out". Returns a new array.
 */
export function allowedGroupings(operation: MetricSpec["operation"], of: MetricSpec["of"]): MetricSpec["groupBy"][] {
  throw new Error("not implemented");
}
// FACTORY:END allowed-groupings

// FACTORY:BEGIN format-metric-value
/**
 * A value as text. "cents": formatCents(value). "count": value.toLocaleString("en-US").
 * "percent": value.toFixed(1) followed by "%".
 */
export function formatMetricValue(unit: MetricResult["unit"], value: number): string {
  throw new Error("not implemented");
}
// FACTORY:END format-metric-value

// FACTORY:BEGIN metric-period
/**
 * The months a metric covers. Start from the months of
 * monthlyCashFlow(data.accounts, data.transactions, data.labels) over ALL the data, before any
 * filter (it returns newest first, with no gaps). If spec.fullMonths, drop the earliest and the
 * newest, which may be partial. For operations other than "change": months = the newest
 * spec.months of what is left, or all of them if fewer; previous = []. For "change": months needs
 * exactly spec.months and previous is the spec.months just before them; fewer than 2 * spec.months
 * left is not enough data. Returns null when there is not enough data or no month is left. Both
 * arrays are oldest first. Changes none of its inputs.
 */
export function metricPeriod(data: DataSet, spec: MetricSpec): MetricPeriod | null {
  throw new Error("not implemented");
}
// FACTORY:END metric-period

// FACTORY:BEGIN metric-contributions
/**
 * The matching transactions of the given months, in data.transactions order. A transaction
 * counts if its month (date.slice(0, 7)) is in `months`, its label category (data.labels[id],
 * looked up only with Object.hasOwn) equals spec.category when that is given, and
 * cleanMerchant(merchant) equals spec.merchant when that is given. Its cents come from
 * flowOf(type of its account or undefined, amountCents, category or null): spec.of "in" is
 * inCents, "out" is outCents, "net" is inCents - outCents. A contribution of 0 is left out.
 * Each result is { month, category (label or null), merchant: cleanMerchant(merchant), cents }.
 * Changes none of its inputs.
 */
export function metricContributions(data: DataSet, spec: MetricSpec, months: string[]): Contribution[] {
  throw new Error("not implemented");
}
// FACTORY:END metric-contributions

// FACTORY:BEGIN ratio-divisor
/**
 * What a ratio divides by: the total inCents (ratioTo "in") or outCents (ratioTo "out") of
 * flowOf over ALL transactions whose month is in `months`; no filters apply. Labels only with
 * Object.hasOwn. No -0. Changes none of its inputs.
 */
export function ratioDivisor(data: DataSet, ratioTo: "in" | "out", months: string[]): number {
  throw new Error("not implemented");
}
// FACTORY:END ratio-divisor
```

## Context
Types are at the top of packages/shared/src/metrics.ts. monthlyCashFlow and flowOf: packages/shared/src/cash-flow.ts. formatCents: packages/shared/src/money.ts. cleanMerchant: packages/shared/src/labels.ts. MetricSpec: packages/shared/src/schemas.ts (metricFields). chartData and chartTransactions in packages/shared/src/charts.ts do similar work.

## Tests
packages/shared/src/metrics.test.ts: describe blocks 'allowedGroupings', 'formatMetricValue', 'months', 'matching', 'values' (ratioDivisor).

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
