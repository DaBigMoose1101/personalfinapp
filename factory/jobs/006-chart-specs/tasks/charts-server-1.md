target: packages/server/src/charts.ts
markers: same-chart-spec, remove-chart

## Functions

### same-chart-spec

```ts
/**
 * Whether two specs are identical: the same title, type, groupBy, months, category and
 * merchant (a missing one equals an undefined one), and the same `show` values in the same
 * order.
 */
export function sameChartSpec(a: ChartSpec, b: ChartSpec): boolean {
  throw new Error("not implemented");
}
```

### remove-chart

```ts
/**
 * Deletes a chart, inside enqueue. A chartId that is not in listChartIds(dir) (whatever its
 * form, such as "../rules") throws ChangeError 400 NO_CHART and touches nothing.
 */
export function removeChart(dir: string, chartId: string): Promise<void> {
  throw new Error("not implemented");
}
```

## Context

The imports and the constants NO_CHART and TOO_MANY_CHARTS are at the top of the target file.
- `enqueue<T>(task: () => Promise<T>): Promise<T>` (queue.ts).
- `new ChangeError(400, message)` (labeling.ts). NO_CATEGORY and NO_MATCH are the messages.
- `listChartIds(dir)`, `listCharts(dir): Promise<{ id; spec }[]>`, `writeChart(dir, id, spec)`, `deleteChart(dir, id)`, `readDataFile(dir, CATEGORIES_FILE): Promise<string[]>` (storage.ts).
- `readDataSet(dir)` (overview.ts): { accounts, transactions, labels: effective labels }.
- `chartData(data, spec): { months, points: { name; cents: number[] }[], rest }` (shared/src/charts.ts).
- `SaveChartInput` is a ChartSpec plus `chartId?: string`. To drop it: `const { chartId, ...spec } = input;`
- How labeling.ts checks a category: `[...(CATEGORIES as readonly string[]), ...custom].includes(category)`.

## Tests

packages/server/src/charts.test.ts (the sameChartSpec, saveChart and removeChart parts).

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

