# patch metrics.ts.patch-1

target: packages/shared/src/metrics.ts
markers: month-rows, metric-result

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two functions in `packages/shared/src/metrics.ts`: `month-rows` and `metric-result`.
The errors are TypeScript type errors due to `noUncheckedIndexedAccess`.
1. In `month-rows`, `ratioDivisor` is called with `spec.ratioTo` which might be undefined, but inside the "ratio" case it's guaranteed to exist. So I need to use `spec.ratioTo!`.
2. In `metric-result`, `period.months[0]`, `period.months[period.months.length - 1]`, etc., might be undefined due to strict indexing, but since `period` exists and has months, I can use non-null assertions `!`.

Let's look at the code provided in the prompt:

`month-rows`:
```ts
    const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo, [month]) : 0;
```
Fix: `ratioDivisor(data, spec.ratioTo!, [month])`

`metric-result`:
```ts
  const months = { from: period.months[0], to: period.months[period.months.length - 1] };
  const previousMonths =
    spec.operation === "change"
      ? { from: period.previous[0], to: period.previous[period.previous.length - 1] }
      : null;
```
Fix:
```ts
  const months = { from: period.months[0]!, to: period.months[period.months.length - 1]! };
  const previousMonths =
    spec.operation === "change"
      ? { from: period.previous[0]!, to: period.previous[period.previous.length - 1]! }
      : null;
```

Let's verify the exact lines and ensure I replace the whole function between the FACTORY markers.

Function 1: `month-rows`
Current:
```ts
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
```
Fixed `month-rows`:
```ts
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
    const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo!, [month]) : 0;
    return { name: month, ...metricValue(spec.operation, cents, [], 1, divisor) };
  });
}
```

Function 2: `metric-result`
Current:
```ts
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
```
Fixed `metric-result`:
```ts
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

### Tool write_function

```
{"marker":"month-rows","code":"/**\n * One row per month of `months` (already oldest first), in that order, zeros included:\n * { name: month, ...metricValue(spec.operation, that month's cents from `used`, [], 1, divisor) }.\n * For \"ratio\" the divisor is ratioDivisor(data, spec.ratioTo, [month]), that month's own;\n * otherwise pass 0. Only \"sum\", \"count\" and \"ratio\" reach here.\n */\nexport function monthRows(data: DataSet, spec: MetricSpec, months: string[], used: Contribution[]): MetricRow[] {\n  const monthCents = new Map<string, number[]>();\n  for (const m of months) {\n    monthCents.set(m, []);\n  }\n  for (const c of used) {\n    const arr = monthCents.get(c.month);\n    if (arr) arr.push(c.cents);\n  }\n\n  return months.map((month) => {\n    const cents = monthCents.get(month) ?? [];\n    const divisor = spec.operation === \"ratio\" ? ratioDivisor(data, spec.ratioTo!, [month]) : 0;\n    return { name: month, ...metricValue(spec.operation, cents, [], 1, divisor) };\n  });\n}"}
```

→

```
OK: wrote 22 lines between the month-rows markers; still to write: metric-result
```

### Tool write_function

```
{"marker":"metric-result","code":"/**\n * Everything a metric shows. data.labels are already the effective labels.\n * unit: \"count\" for operation \"count\", \"percent\" for \"ratio\", else \"cents\".\n * period = metricPeriod(data, spec). null: { unit, months: null, previousMonths: null, rows: [], rest: null }.\n * months = { from: first of period.months, to: last }; previousMonths is the same of\n * period.previous for \"change\", else null.\n * used = metricContributions(data, spec, period.months); the previous ones likewise from\n * period.previous (an empty list gives []).\n * divisor = ratioDivisor(data, spec.ratioTo, period.months) for \"ratio\", else 0.\n * spec.groupBy \"none\": rows is one row { name: null, ...metricValue(spec.operation, used cents,\n * previous cents, period.months.length, divisor) }, even when nothing matches; rest null.\n * \"month\": rows = monthRows(data, spec, period.months, used); rest null.\n * \"category\" or \"merchant\": rows and rest from groupRows(spec, used, previousUsed,\n * period.months.length, divisor).\n * Changes none of its inputs.\n */\nexport function metricResult(data: DataSet, spec: MetricSpec): MetricResult {\n  const unit: MetricResult[\"unit\"] =\n    spec.operation === \"count\" ? \"count\" : spec.operation === \"ratio\" ? \"percent\" : \"cents\";\n\n  const period = metricPeriod(data, spec);\n  if (!period) {\n    return { unit, months: null, previousMonths: null, rows: [], rest: null };\n  }\n\n  const months = { from: period.months[0]!, to: period.months[period.months.length - 1]! };\n  const previousMonths =\n    spec.operation === \"change\"\n      ? { from: period.previous[0]!, to: period.previous[period.previous.length - 1]! }\n      : null;\n\n  const used = metricContributions(data, spec, period.months);\n  const previousUsed =\n    spec.operation === \"change\" ? metricContributions(data, spec, period.previous) : [];\n\n  const divisor = spec.operation === \"ratio\" ? ratioDivisor(data, spec.ratioTo!, period.months) : 0;\n\n  if (spec.groupBy === \"none\") {\n    const allCents = used.map((c) => c.cents);\n    const allPrevCents = previousUsed.map((c) => c.cents);\n    return {\n      unit,\n      months,\n      previousMonths,\n      rows: [{ name: null, ...metricValue(spec.operation, allCents, allPrevCents, period.months.length, divisor) }],\n      rest: null,\n    };\n  }\n\n  if (spec.groupBy === \"month\") {\n    return {\n      unit,\n      months,\n      previousMonths,\n      rows: monthRows(data, spec, period.months, used),\n      rest: null,\n    };\n  }\n\n  // \"category\" or \"merchant\"\n  const { rows, rest } = groupRows(spec, used, previousUsed, period.months.length, divisor);\n  return {\n    unit,\n    months,\n    previousMonths,\n    rows,\n    rest,\n  };\n}"}
```

→

```
OK: wrote 69 lines between the metric-result markers; all functions written
```

## Stopped: every marker written
