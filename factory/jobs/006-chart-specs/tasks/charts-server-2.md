target: packages/server/src/charts.ts
markers: save-chart

## Functions

### save-chart

```ts
/**
 * Creates or replaces a chart, all inside enqueue. The input is already validated. The stored
 * spec is the input without chartId. Checks, in this order, each throwing ChangeError 400 and
 * writing nothing:
 * 1. input.chartId given and not in listChartIds(dir): NO_CHART;
 * 2. input.category given and neither in CATEGORIES nor in the stored CATEGORIES_FILE:
 *    NO_CATEGORY;
 * 3. input.merchant given and no transaction (of readDataSet(dir)) has
 *    cleanMerchant(merchant) === input.merchant: NO_MATCH.
 * With a chartId, that chart is replaced (writeChart), even if its file is damaged. Without
 * one: if a chart of listCharts(dir) is sameChartSpec as the new spec, its id is used and
 * nothing is written; else if listChartIds(dir) already has MAX_CHARTS or more:
 * TOO_MANY_CHARTS (400); else it is written under randomUUID(). Resolves to that id and
 * hasData: whether any cents value in chartData(data, spec).points is not 0.
 */
export function saveChart(dir: string, input: SaveChartInput): Promise<{ chartId: string; hasData: boolean }> {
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

packages/server/src/charts.test.ts (the saveChart parts). Write the code directly without drafting it at length first.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

