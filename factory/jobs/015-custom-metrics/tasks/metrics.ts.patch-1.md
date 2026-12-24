target: packages/shared/src/metrics.ts
markers: month-rows, metric-result

## Functions (current code)
```ts
// FACTORY:BEGIN month-rows
/**
 * One row per month of `months` (already oldest first), in that order, zeros included:
 * { name: month, ...metricValue(spec.operation, that month's cents from `used`, [], 1, divisor) }.
 * For "ratio" the divisor is ratioDivisor(data, spec.ratioTo, [month]), that month's own;
 * otherwise pass 0. Only "sum", "count" and "ratio" reach here.
 */
export function monthRows(data: DataSet, spec: MetricSpec, months: string[], used: Contribution[]): MetricRow[] {
  const monthCents = new Map<string, number[]>();
  for (const m of months) {
    monthCents.set(m, []);
  }
  for (const c of used) {
    const arr = monthCents.get(c.month);
    if (arr) arr.push(c.cents);
  }

  return months.map((month) => {
    const cents = monthCents.get(month) ?? [];
    const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo, [month]) : 0;
    return { name: month, ...metricValue(spec.operation, cents, [], 1, divisor) };
  });
}
// FACTORY:END month-rows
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
  const unit: MetricResult["unit"] =
    spec.operation === "count" ? "count" : spec.operation === "ratio" ? "percent" : "cents";

  const period = metricPeriod(data, spec);
  if (!period) {
    return { unit, months: null, previousMonths: null, rows: [], rest: null };
  }

  const months = { from: period.months[0], to: period.months[period.months.length - 1] };
  const previousMonths =
    spec.operation === "change"
      ? { from: period.previous[0], to: period.previous[period.previous.length - 1] }
      : null;

  const used = metricContributions(data, spec, period.months);
  const previousUsed =
    spec.operation === "change" ? metricContributions(data, spec, period.previous) : [];

  const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo, period.months) : 0;

  if (spec.groupBy === "none") {
    const allCents = used.map((c) => c.cents);
    const allPrevCents = previousUsed.map((c) => c.cents);
    return {
      unit,
      months,
      previousMonths,
      rows: [{ name: null, ...metricValue(spec.operation, allCents, allPrevCents, period.months.length, divisor) }],
      rest: null,
    };
  }

  if (spec.groupBy === "month") {
    return {
      unit,
      months,
      previousMonths,
      rows: monthRows(data, spec, period.months, used),
      rest: null,
    };
  }

  // "category" or "merchant"
  const { rows, rest } = groupRows(spec, used, previousUsed, period.months.length, divisor);
  return {
    unit,
    months,
    previousMonths,
    rows,
    rest,
  };
}
// FACTORY:END metric-result
```

## Output
```
metrics.ts(288,69): error TS2345: Argument of type '"out" | "in" | undefined' is not assignable to parameter of type '"out" | "in"'.   (in month-rows)
metrics.ts(424,67): same error.   (in metric-result)
metrics.ts(431,7), (441,7), (452,5): error TS2322: Type '{ from: string | undefined; to: string | undefined; }' is not assignable to type '{ from: string; to: string; }'.
metrics.ts(432,7), (442,7), (453,5): same for previousMonths.
```

## Diagnosis and fixes
Tests pass; only the type check fails (noUncheckedIndexedAccess).
1. Where ratioDivisor is called, pass spec.ratioTo! (a "ratio" always has ratioTo).
2. In metric-result, use non-null assertions on the array elements: period.months[0]!, period.months[period.months.length - 1]!, and the same for period.previous.
Change nothing else.

## Context
Types and the constant MAX_METRIC_GROUPS are at the top of packages/shared/src/metrics.ts; metricPeriod, metricContributions and ratioDivisor in the same file are written. groupPoints in packages/shared/src/charts.ts is a similar grouping.

## Tests
packages/shared/src/metrics.test.ts: all describe blocks, especially 'the example data', 'values', 'groups'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
