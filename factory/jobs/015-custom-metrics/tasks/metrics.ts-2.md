target: packages/shared/src/metrics.ts
markers: metric-value, month-rows, group-rows, metric-result

## Functions
```ts
// FACTORY:BEGIN metric-value
/**
 * One row's result from the contributions (cents) of the period (`cents`) and, for "change",
 * of the previous period (`previous`). percent is null except for "change".
 * - "sum": value = total of cents.
 * - "average": Math.round(total / monthCount).
 * - "count": cents.length.
 * - "ratio": Math.round((total / divisor) * 1000) / 10, or null if divisor is 0 or less.
 * - "change": value = total - previous total; percent = Math.round((value / previous total) * 1000) / 10,
 *   or null if the previous total is 0 or less.
 * Neither value nor percent is ever -0. Changes none of its inputs.
 */
export function metricValue(
  operation: MetricSpec["operation"],
  cents: number[],
  previous: number[],
  monthCount: number,
  divisor: number,
): MetricValue {
  throw new Error("not implemented");
}
// FACTORY:END metric-value

// FACTORY:BEGIN month-rows
/**
 * One row per month of `months` (already oldest first), in that order, zeros included:
 * { name: month, ...metricValue(spec.operation, that month's cents from `used`, [], 1, divisor) }.
 * For "ratio" the divisor is ratioDivisor(data, spec.ratioTo, [month]), that month's own;
 * otherwise pass 0. Only "sum", "count" and "ratio" reach here.
 */
export function monthRows(data: DataSet, spec: MetricSpec, months: string[], used: Contribution[]): MetricRow[] {
  throw new Error("not implemented");
}
// FACTORY:END month-rows

// FACTORY:BEGIN group-rows
/**
 * Rows by spec.groupBy "category" (Contribution.category) or "merchant" (Contribution.merchant);
 * a null name (unlabeled or no merchant) is a group of its own. One row per group with a
 * contribution in `used` or in `previous`:
 * { name, ...metricValue(spec.operation, the group's cents, its previous cents, monthCount, divisor) }.
 * Sorted by Math.abs(value) descending (null counts as 0), then name ascending with plain < (not
 * localeCompare), null name last. rows keeps the first MAX_METRIC_GROUPS. rest is null when there
 * are no others, else { groups: how many others, ...metricValue over the others' combined cents
 * and combined previous cents }. Group with a Map (names such as "constructor" and "__proto__" are
 * safe). Changes none of its inputs.
 */
export function groupRows(
  spec: MetricSpec,
  used: Contribution[],
  previous: Contribution[],
  monthCount: number,
  divisor: number,
): { rows: MetricRow[]; rest: MetricRest } {
  throw new Error("not implemented");
}
// FACTORY:END group-rows

// FACTORY:BEGIN metric-result
/**
 * Everything a metric shows. data.labels are already the effective labels.
 * unit: "count" for operation "count", "percent" for "ratio", else "cents".
 * period = metricPeriod(data, spec). null: { unit, months: null, previousMonths: null, rows: [], rest: null }.
 * months = { from: first of period.months, to: last }; previousMonths is the same of
 * period.previous for "change", else null.
 * used = metricContributions(data, spec, period.months); the previous ones likewise from
 * period.previous (an empty list gives []).
 * divisor = ratioDivisor(data, spec.ratioTo, period.months) for "ratio", else 0.
 * spec.groupBy "none": rows is one row { name: null, ...metricValue(spec.operation, used cents,
 * previous cents, period.months.length, divisor) }, even when nothing matches; rest null.
 * "month": rows = monthRows(data, spec, period.months, used); rest null.
 * "category" or "merchant": rows and rest from groupRows(spec, used, previousUsed,
 * period.months.length, divisor).
 * Changes none of its inputs.
 */
export function metricResult(data: DataSet, spec: MetricSpec): MetricResult {
  throw new Error("not implemented");
}
// FACTORY:END metric-result
```

## Context
Types and the constant MAX_METRIC_GROUPS are at the top of packages/shared/src/metrics.ts; metricPeriod, metricContributions and ratioDivisor in the same file are written. groupPoints in packages/shared/src/charts.ts is a similar grouping.

## Tests
packages/shared/src/metrics.test.ts: all describe blocks, especially 'the example data', 'values', 'groups'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
