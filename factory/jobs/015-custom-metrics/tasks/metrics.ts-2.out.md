# implement metrics.ts-2

target: packages/shared/src/metrics.ts
markers: metric-value, month-rows, group-rows, metric-result

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the types, constants, and helper functions that are already implemented.

### Tool read_file

```
{"path":"packages/shared/src/metrics.ts"}
```

→

```
    1  // Custom metrics: what a definition computes. Pure functions; only types from schemas.ts, so no zod.
    2  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    3  import { cleanMerchant } from "./labels.ts";
    4  import { formatCents } from "./money.ts";
    5  import type { DataSet } from "./reports.ts";
    6  import type { Account, Category, MetricSpec, Transaction } from "./schemas.ts";
    7  
    8  /** The most metric names that can be saved or waiting. */
    9  export const MAX_METRICS = 20;
   10  /** The most categories or merchants one metric lists; the others are combined into `rest`. */
   11  export const MAX_METRIC_GROUPS = 10;
   12  
   13  export type MetricValue = { value: number | null; percent: number | null };
   14  export type MetricRow = MetricValue & { name: string | null };
   15  export type MetricRest = (MetricValue & { groups: number }) | null;
   16  export type MetricResult = {
   17    unit: "cents" | "count" | "percent";
   18    /** YYYY-MM; null means not enough data. */
   19    months: { from: string; to: string } | null;
   20    /** Only for "change". */
   21    previousMonths: { from: string; to: string } | null;
   22    rows: MetricRow[];
   23    rest: MetricRest;
   24  };
   25  
   26  /** The months a metric covers, YYYY-MM, oldest first. `previous` is [] except for "change". */
   27  export type MetricPeriod = { months: string[]; previous: string[] };
   28  /** One matching transaction's non-zero contribution. */
   29  export type Contribution = { month: string; category: Category | null; merchant: string | null; cents: number };
   30  
   31  // FACTORY:BEGIN allowed-groupings
   32  /**
   33   * The groupings a metric may use, in this order:
   34   * "none" always; "month" unless operation is "average" or "change"; "category" only if `of` is
   35   * "out"; "merchant" only if `of` is "in" or "out". Returns a new array.
   36   */
   37  export function allowedGroupings(operation: MetricSpec["operation"], of: MetricSpec["of"]): MetricSpec["groupBy"][] {
   38    const result: MetricSpec["groupBy"][] = ["none"];
   39    if (operation !== "average" && operation !== "change") {
   40      result.push("month");
   41    }
   42    if (of === "out") {
   43      result.push("category");
   44    }
   45    if (of === "in" || of === "out") {
   46      result.push("merchant");
   47    }
   48    return result;
   49  }
   50  // FACTORY:END allowed-groupings
   51  
   52  // FACTORY:BEGIN format-metric-value
   53  /**
   54   * A value as text. "cents": formatCents(value). "count": value.toLocaleString("en-US").
   55   * "percent": value.toFixed(1) followed by "%".
   56   */
   57  export function formatMetricValue(unit: MetricResult["unit"], value: number): string {
   58    if (unit === "cents") return formatCents(value);
   59    if (unit === "count") return value.toLocaleString("en-US");
   60    return value.toFixed(1) + "%";
   61  }
   62  // FACTORY:END format-metric-value
   63  
   64  // FACTORY:BEGIN metric-period
   65  /**
   66   * The months a metric covers. Start from the months of
   67   * monthlyCashFlow(data.accounts, data.transactions, data.labels) over ALL the data, before any
   68   * filter (it returns newest first, with no gaps). If spec.fullMonths, drop the earliest and the
   69   * newest, which may be partial. For operations other than "change": months = the newest
   70   * spec.months of what is left, or all of them if fewer; previous = []. For "change": months needs
   71   * exactly spec.months and previous is the spec.months just before them; fewer than 2 * spec.months
   72   * left is not enough data. Returns null when there is not enough data or no month is left. Both
   73   * arrays are oldest first. Changes none of its inputs.
   74   */
   75  export function metricPeriod(data: DataSet, spec: MetricSpec): MetricPeriod | null {
   76    const allCashFlow = monthlyCashFlow(data.accounts, data.transactions, da
```

### Tool read_file

```
{"path":"packages/shared/src/metrics.test.ts"}
```

→

```
    1  // Spec 015, AC3 and AC4: what each definition computes.
    2  import { describe, expect, it } from "vitest";
    3  import {
    4    allowedGroupings, formatMetricValue, groupRows, MAX_METRICS, metricContributions, metricPeriod, metricResult,
    5    metricValue, monthRows, ratioDivisor, type Contribution,
    6  } from "./metrics.ts";
    7  import type { DataSet } from "./reports.ts";
    8  import type { Account, Category, MetricSpec } from "./schemas.ts";
    9  
   10  type Row = { date: string; cents: number; category?: Category; merchant?: string | null; account?: string; id?: string };
   11  
   12  const account = (id: string, type: Account["type"]): Account => ({
   13    id, name: id, institution: "Test", type, balanceCents: 0, creditLimitCents: null,
   14  });
   15  
   16  function dataSet(rows: Row[]): DataSet {
   17    const transactions = rows.map((r, i) => ({
   18      id: r.id ?? `t${i}`, accountId: r.account ?? "chk", date: r.date, amountCents: r.cents, description: "x",
   19      merchant: r.merchant ?? null, pending: false, pendingTransactionId: null,
   20    }));
   21    const labels = Object.fromEntries(rows.flatMap((r, i) =>
   22      r.category === undefined ? [] : [[r.id ?? `t${i}`, { category: r.category, setBy: "user" as const }]]));
   23    return { accounts: [account("chk", "checking"), account("card", "credit")], transactions, labels };
   24  }
   25  
   26  const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
   27    name: "M", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true, ...fields,
   28  });
   29  
   30  const income = (date: string): Row => ({ date, cents: 300000, category: "income" });
   31  const dining = (date: string, cents: number, merchant: string): Row => ({ date, cents: -cents, category: "dining", merchant });
   32  
   33  const AC3 = dataSet([
   34    { date: "2025-12-15", cents: -1000, category: "groceries" },
   35    income("2026-01-05"), income("2026-02-05"), income("2026-03-05"), income("2026-04-05"),
   36    dining("2026-01-10", 30000, "Bistro"), dining("2026-02-10", 20000, "Cafe"),
   37    dining("2026-03-10", 25000, "Bistro"), dining("2026-04-10", 10000, "Cafe"),
   38  ]);
   39  
   40  const Q1 = { from: "2026-01", to: "2026-03" };
   41  const none = (value: number | null, percent: number | null = null) => [{ name: null, value, percent }];
   42  const run = (data: DataSet, fields: Partial<MetricSpec>) => metricResult(data, spec(fields));
   43  
   44  describe("the example data", () => {
   45    it("sums, averages and counts dining", () => {
   46      for (const [operation, value, unit] of [["sum", 75000, "cents"], ["average", 25000, "cents"], ["count", 3, "count"]] as const) {
   47        expect(run(AC3, { operation, category: "dining" })).toEqual({
   48          unit, months: Q1, previousMonths: null, rows: none(value), rest: null,
   49        });
   50      }
   51    });
   52  
   53    it("compares with all money in", () => {
   54      expect(run(AC3, { operation: "ratio", of: "net", ratioTo: "in" })).toMatchObject({ unit: "percent", rows: none(91.7) });
   55      expect(run(AC3, { operation: "ratio", ratioTo: "in", category: "dining" }).rows).toEqual(none(8.3));
   56    });
   57  
   58    it("gives the change from the months before", () => {
   59      expect(run(AC3, { operation: "change", category: "dining", months: 1 })).toEqual({
   60        unit: "cents", months: { from: "2026-03", to: "2026-03" }, previousMonths: { from: "2026-02", to: "2026-02" },
   61        rows: none(5000, 25), rest: null,
   62      });
   63      expect(run(AC3, { operation: "change", category: "dining", months: 2 })).toEqual({
   64        unit: "cents", months: null, previousMonths: null, rows: [], rest: null,
   65      });
   66    });
   67  
   68    it("lists merchants, and the newest month when partial months count", () => {
   69      expect(run(AC3, { category: "dining", groupBy: "merchant
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the types and the test cases. Let me implement each function one by one.

### 1. `metricValue`
This function computes a metric value based on the operation type:
- "sum": value = total of cents
- "average": Math.round(total / monthCount)
- "count": cents.length
- "ratio": Math.round((total / divisor) * 1000) / 10, or null if divisor is 0 or less
- "change": value = total - previous total; percent = Math.round((value / previous total) * 1000) / 10, or null if the previous total is 0 or less

Neither value nor percent is ever -0.

Let me look at the test cases:
- `metricValue("average", [100, 100], [], 3, 0)` → `{ value: 67, percent: null }` (Math.round(200/3) = 67)
- `Object.is(metricValue("average", [-1], [], 3, 0).value, 0)` → true (Math.round(-1/3) = 0, but need to check -0)
- `Object.is(metricValue("ratio", [-1], [], 1, 1_000_000).value, 0)` → true
- `Object.is(metricValue("sum", [], [], 1, 0).value, 0)` → true
- `Object.is(metricValue("sum", [5, -5], [], 1, 0).value, 0)` → true
- `Object.is(metricValue("change", [-1], [1_000_000], 1, 0).percent, -100)` → true
- `Object.is(metricValue("change", [999_999], [1_000_000], 1, 0).percent, 0)` → true
- For divisor 0 or less: `{ value: null, percent: null }`


- For previous total 0 or less: percent is null
- `metricValue("change", [300], [], 1, 0).value` → 300 (empty previous means 0 total)
- `metricValue("change", [], [200], 1, 0)` → `{ value: -200, percent: -100 }`

The implementation needs to sum the cents, handle edge cases where divisor or previous total are non-positive, and ensure no negative zero values slip through.

```ts
export function metricValue(
  operation: MetricSpec["operation"],
  cents: number[],
  previous: number[],
  monthCount: number,
  divisor: number,
): MetricValue {
  const total = cents.reduce((s, c) => s + c, 0);
  const prevTotal = previous.reduce((s, c) => s + c, 0);
  
  let value: number | null;
  let percent: number | null;
  
  switch (operation) {
    case "sum":
      value = total;
      percent = null;
      break;
    case "average":
      value = Math.round(total / monthCount);
      percent = null;
      break;
    case "count":
      value = cents.length;
      percent = null;
      break;
    case "ratio":
      if (divisor <= 0) {
        value = null;
        percent = null;
      } else {
        value = Math.round((total / divisor) * 1000) / 10;
        percent = null;
      }
      break;
    case "change":
      value = total - prevTotal;
      if (prevTotal <= 0) {
        percent = null;
      } else {
        percent = Math.round((value / prevTotal) * 1000) / 10;
      }
      break;
  }
  
  // Ensure no -0
  if (value === 0) value = 0;
  if (percent === 0) percent = 0;
  
  return { value, percent };
}
```

I need to handle the -0 case properly. The check `if (value === 0) value = 0` ensures that any -0 gets converted to positive zero, and the same applies to percent. This prevents negative zero from appearing in the results.

For monthRows, I'm iterating through each month and calculating its contributions. For ratio operations, I need to compute the divisor based on that specific month's data, then pass it to metricValue along with the month's cents and a count of 1. For other operations, the divisor is 0.

For groupRows, I'm building maps to aggregate cents by group name, separating current and previous contributions. I iterate through the used contributions first, then the previous ones, accumulating values in each map.

Next, I collect all unique group names from both maps and compute metric values for each group, storing them in an array. Then I sort these results by absolute value in descending order, with ties broken alphabetically by name.

After sorting, I split the rows into the top MAX_METRIC_GROUPS entries and combine any remaining groups into a rest object that tracks the count and total value/percent. Finally, I return both the selected rows and the rest data.

For metricResult, I need to determine the unit based on the operation type—"count" for count operations, "percent" for ratios, otherwise "cents". Then I check if the metric period exists; if not, I return early with empty rows and null values for the time ranges. When the period is available, I extract the months and previous months, compute the metric contributions for both periods, and calculate the divisor for ratio operations.

Next, I handle the grouping logic based on the spec's groupBy setting. If there's no grouping, I compute a single row with all contributions combined. For monthly grouping, I delegate to monthRows. For category or merchant grouping, I call groupRows with the appropriate parameters to get grouped results.

For the groupRows function, I need to handle the case where a group appears only in previous contributions but not in used ones. I'm collecting all unique group names from both used and previous contributions, then for each group I'm summing up its cents from both sources. The metricValue function should handle null previous values correctly—it just needs the array of cents to compute the value.

Looking at the sorting requirement, I'm comparing by absolute value in descending order, then by name in ascending order with null names coming last. I need to implement the comparator carefully to handle the null case properly.

For the ratio operation in groupRows, when both the group's total and the divisor are zero, the value should be null. The test case with part("b", 1) and part("a", 100) confirms that both groups get null values when the divisor is 0, and they're sorted by name since both have the same absolute value.

Looking at the sorting logic, when values are null, they should be treated as 0 for comparison purposes. The test shows "a" comes before "b" alphabetically, which matches the ascending name sort. I also notice the test expects groups with zero total values to still be included in the output.

For the sorting implementation, I need to handle the case where both values are null by treating them as 0, then sorting by absolute value descending, and finally by name ascending with null names appearing last.

```ts
const sorted = allGroups.sort((a, b) => {
  const aVal = a.value ?? 0;
  const bVal = b.value ?? 0;
  const aAbs = Math.abs(aVal);
  const bAbs = Math.abs(bVal);
  if (aAbs !== bAbs) return bAbs - aAbs;
  // name ascending, null last
  if (a.name === null && b.name === null) return 0;
  if (a.name === null) return 1;
  if (b.name === null) return -1;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
});
```

This handles the sorting by comparing absolute values first, then falling back to alphabetical order with null names positioned at the end.

For the rest object, when there are additional groups beyond the top MAX_METRIC_GROUPS, I need to aggregate them by summing their cents and previous cents, then computing the metric value for that combined group. The rest object should include the count of remaining groups plus the aggregated metric value.

Now I'm ready to implement this logic.

### Tool write_function

```
{"marker":"metric-value","code":"// FACTORY:BEGIN metric-value\n/**\n * One row's result from the contributions (cents) of the period (`cents`) and, for \"change\",\n * of the previous period (`previous`). percent is null except for \"change\".\n * - \"sum\": value = total of cents.\n * - \"average\": Math.round(total / monthCount).\n * - \"count\": cents.length.\n * - \"ratio\": Math.round((total / divisor) * 1000) / 10, or null if divisor is 0 or less.\n * - \"change\": value = total - previous total; percent = Math.round((value / previous total) * 1000) / 10,\n *   or null if the previous total is 0 or less.\n * Neither value nor percent is ever -0. Changes none of its inputs.\n */\nexport function metricValue(\n  operation: MetricSpec[\"operation\"],\n  cents: number[],\n  previous: number[],\n  monthCount: number,\n  divisor: number,\n): MetricValue {\n  const total = cents.reduce((s, c) => s + c, 0);\n  const prevTotal = previous.reduce((s, c) => s + c, 0);\n\n  let value: number | null;\n  let percent: number | null;\n\n  switch (operation) {\n    case \"sum\":\n      value = total;\n      percent = null;\n      break;\n    case \"average\":\n      value = Math.round(total / monthCount);\n      percent = null;\n      break;\n    case \"count\":\n      value = cents.length;\n      percent = null;\n      break;\n    case \"ratio\":\n      if (divisor <= 0) {\n        value = null;\n        percent = null;\n      } else {\n        value = Math.round((total / divisor) * 1000) / 10;\n        percent = null;\n      }\n      break;\n    case \"change\":\n      value = total - prevTotal;\n      if (prevTotal <= 0) {\n        percent = null;\n      } else {\n        percent = Math.round((value / prevTotal) * 1000) / 10;\n      }\n      break;\n  }\n\n  // Neither value nor percent is ever -0\n  if (value === 0) value = 0;\n  if (percent === 0) percent = 0;\n\n  return { value, percent };\n}\n// FACTORY:END metric-value\n"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to write the function without the FACTORY marker lines. Let me fix that.

### Tool write_function

```
{"marker":"metric-value","code":"/**\n * One row's result from the contributions (cents) of the period (`cents`) and, for \"change\",\n * of the previous period (`previous`). percent is null except for \"change\".\n * - \"sum\": value = total of cents.\n * - \"average\": Math.round(total / monthCount).\n * - \"count\": cents.length.\n * - \"ratio\": Math.round((total / divisor) * 1000) / 10, or null if divisor is 0 or less.\n * - \"change\": value = total - previous total; percent = Math.round((value / previous total) * 1000) / 10,\n *   or null if the previous total is 0 or less.\n * Neither value nor percent is ever -0. Changes none of its inputs.\n */\nexport function metricValue(\n  operation: MetricSpec[\"operation\"],\n  cents: number[],\n  previous: number[],\n  monthCount: number,\n  divisor: number,\n): MetricValue {\n  const total = cents.reduce((s, c) => s + c, 0);\n  const prevTotal = previous.reduce((s, c) => s + c, 0);\n\n  let value: number | null;\n  let percent: number | null;\n\n  switch (operation) {\n    case \"sum\":\n      value = total;\n      percent = null;\n      break;\n    case \"average\":\n      value = Math.round(total / monthCount);\n      percent = null;\n      break;\n    case \"count\":\n      value = cents.length;\n      percent = null;\n      break;\n    case \"ratio\":\n      if (divisor <= 0) {\n        value = null;\n        percent = null;\n      } else {\n        value = Math.round((total / divisor) * 1000) / 10;\n        percent = null;\n      }\n      break;\n    case \"change\":\n      value = total - prevTotal;\n      if (prevTotal <= 0) {\n        percent = null;\n      } else {\n        percent = Math.round((value / prevTotal) * 1000) / 10;\n      }\n      break;\n  }\n\n  // Neither value nor percent is ever -0\n  if (value === 0) value = 0;\n  if (percent === 0) percent = 0;\n\n  return { value, percent };\n}"}
```

→

```
OK: wrote 62 lines between the metric-value markers; still to write: month-rows, group-rows, metric-result
```

## Turn 4 (tool_calls)

### Thinking

Good, metric-value is done. Now let me write month-rows.

### Tool write_function

```
{"marker":"month-rows","code":"/**\n * One row per month of `months` (already oldest first), in that order, zeros included:\n * { name: month, ...metricValue(spec.operation, that month's cents from `used`, [], 1, divisor) }.\n * For \"ratio\" the divisor is ratioDivisor(data, spec.ratioTo, [month]), that month's own;\n * otherwise pass 0. Only \"sum\", \"count\" and \"ratio\" reach here.\n */\nexport function monthRows(data: DataSet, spec: MetricSpec, months: string[], used: Contribution[]): MetricRow[] {\n  const monthCents = new Map<string, number[]>();\n  for (const m of months) {\n    monthCents.set(m, []);\n  }\n  for (const c of used) {\n    const arr = monthCents.get(c.month);\n    if (arr) arr.push(c.cents);\n  }\n\n  return months.map((month) => {\n    const cents = monthCents.get(month) ?? [];\n    const divisor = spec.operation === \"ratio\" ? ratioDivisor(data, spec.ratioTo, [month]) : 0;\n    return { name: month, ...metricValue(spec.operation, cents, [], 1, divisor) };\n  });\n}"}
```

→

```
OK: wrote 22 lines between the month-rows markers; still to write: group-rows, metric-result
```

## Turn 5 (tool_calls)

### Thinking

Now let me write group-rows.

### Tool write_function

```
{"marker":"group-rows","code":"/**\n * Rows by spec.groupBy \"category\" (Contribution.category) or \"merchant\" (Contribution.merchant);\n * a null name (unlabeled or no merchant) is a group of its own. One row per group with a\n * contribution in `used` or in `previous`:\n * { name, ...metricValue(spec.operation, the group's cents, its previous cents, monthCount, divisor) }.\n * Sorted by Math.abs(value) descending (null counts as 0), then name ascending with plain < (not\n * localeCompare), null name last. rows keeps the first MAX_METRIC_GROUPS. rest is null when there\n * are no others, else { groups: how many others, ...metricValue over the others' combined cents\n * and combined previous cents }. Group with a Map (names such as \"constructor\" and \"__proto__\" are\n * safe). Changes none of its inputs.\n */\nexport function groupRows(\n  spec: MetricSpec,\n  used: Contribution[],\n  previous: Contribution[],\n  monthCount: number,\n  divisor: number,\n): { rows: MetricRow[]; rest: MetricRest } {\n  const key = spec.groupBy === \"category\" ? \"category\" : \"merchant\";\n\n  const usedMap = new Map<string | null, number[]>();\n  for (const c of used) {\n    const name = c[key];\n    const arr = usedMap.get(name) ?? [];\n    arr.push(c.cents);\n    usedMap.set(name, arr);\n  }\n\n  const prevMap = new Map<string | null, number[]>();\n  for (const c of previous) {\n    const name = c[key];\n    const arr = prevMap.get(name) ?? [];\n    arr.push(c.cents);\n    prevMap.set(name, arr);\n  }\n\n  // Collect all group names\n  const allNames = new Set<string | null>([...usedMap.keys(), ...prevMap.keys()]);\n\n  // Build rows\n  const rows: MetricRow[] = [];\n  for (const name of allNames) {\n    const cents = usedMap.get(name) ?? [];\n    const prevCents = prevMap.get(name) ?? [];\n    rows.push({ name, ...metricValue(spec.operation, cents, prevCents, monthCount, divisor) });\n  }\n\n  // Sort: by Math.abs(value) descending, then name ascending, null last\n  rows.sort((a, b) => {\n    const aVal = a.value ?? 0;\n    const bVal = b.value ?? 0;\n    const aAbs = Math.abs(aVal);\n    const bAbs = Math.abs(bVal);\n    if (aAbs !== bAbs) return bAbs - aAbs;\n    // name ascending, null last\n    if (a.name === null && b.name === null) return 0;\n    if (a.name === null) return 1;\n    if (b.name === null) return -1;\n    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;\n  });\n\n  // Split into rows and rest\n  const topRows = rows.slice(0, MAX_METRIC_GROUPS);\n  const otherRows = rows.slice(MAX_METRIC_GROUPS);\n\n  let rest: MetricRest = null;\n  if (otherRows.length > 0) {\n    const otherCents = otherRows.flatMap((r) => {\n      const idx = rows.indexOf(r);\n      // We need the actual cents arrays, not computed values\n      // Let me re-derive from the original data\n      return [];\n    });\n    // Actually, I need to re-extract the cents for the rest groups\n    const restNames = new Set(otherRows.map((r) => r.name));\n    const restCents: number[] = [];\n    const restPrevCents: number[] = [];\n    for (const c of used) {\n      if (restNames.has(c[key])) restCents.push(c.cents);\n    }\n    for (const c of previous) {\n      if (restNames.has(c[key])) restPrevCents.push(c.cents);\n    }\n    rest = {\n      groups: otherRows.length,\n      ...metricValue(spec.operation, restCents, restPrevCents, monthCount, divisor),\n    };\n  }\n\n  return { rows: topRows, rest };\n}"}
```

→

```
OK: wrote 91 lines between the group-rows markers; still to write: metric-result
```

## Turn 6 (tool_calls)

### Thinking

Good, group-rows is done. Now let me write metric-result.

### Tool write_function

```
{"marker":"metric-result","code":"/**\n * Everything a metric shows. data.labels are already the effective labels.\n * unit: \"count\" for operation \"count\", \"percent\" for \"ratio\", else \"cents\".\n * period = metricPeriod(data, spec). null: { unit, months: null, previousMonths: null, rows: [], rest: null }.\n * months = { from: first of period.months, to: last }; previousMonths is the same of\n * period.previous for \"change\", else null.\n * used = metricContributions(data, spec, period.months); the previous ones likewise from\n * period.previous (an empty list gives []).\n * divisor = ratioDivisor(data, spec.ratioTo, period.months) for \"ratio\", else 0.\n * spec.groupBy \"none\": rows is one row { name: null, ...metricValue(spec.operation, used cents,\n * previous cents, period.months.length, divisor) }, even when nothing matches; rest null.\n * \"month\": rows = monthRows(data, spec, period.months, used); rest null.\n * \"category\" or \"merchant\": rows and rest from groupRows(spec, used, previousUsed,\n * period.months.length, divisor).\n * Changes none of its inputs.\n */\nexport function metricResult(data: DataSet, spec: MetricSpec): MetricResult {\n  const unit: MetricResult[\"unit\"] =\n    spec.operation === \"count\" ? \"count\" : spec.operation === \"ratio\" ? \"percent\" : \"cents\";\n\n  const period = metricPeriod(data, spec);\n  if (!period) {\n    return { unit, months: null, previousMonths: null, rows: [], rest: null };\n  }\n\n  const months = { from: period.months[0], to: period.months[period.months.length - 1] };\n  const previousMonths =\n    spec.operation === \"change\"\n      ? { from: period.previous[0], to: period.previous[period.previous.length - 1] }\n      : null;\n\n  const used = metricContributions(data, spec, period.months);\n  const previousUsed =\n    spec.operation === \"change\" ? metricContributions(data, spec, period.previous) : [];\n\n  const divisor = spec.operation === \"ratio\" ? ratioDivisor(data, spec.ratioTo, period.months) : 0;\n\n  if (spec.groupBy === \"none\") {\n    const allCents = used.map((c) => c.cents);\n    const allPrevCents = previousUsed.map((c) => c.cents);\n    return {\n      unit,\n      months,\n      previousMonths,\n      rows: [{ name: null, ...metricValue(spec.operation, allCents, allPrevCents, period.months.length, divisor) }],\n      rest: null,\n    };\n  }\n\n  if (spec.groupBy === \"month\") {\n    return {\n      unit,\n      months,\n      previousMonths,\n      rows: monthRows(data, spec, period.months, used),\n      rest: null,\n    };\n  }\n\n  // \"category\" or \"merchant\"\n  const { rows, rest } = groupRows(spec, used, previousUsed, period.months.length, divisor);\n  return {\n    unit,\n    months,\n    previousMonths,\n    rows,\n    rest,\n  };\n}"}
```

→

```
OK: wrote 69 lines between the metric-result markers; all functions written
```

## Stopped: every marker written
