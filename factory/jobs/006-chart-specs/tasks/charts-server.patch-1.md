target: packages/server/src/charts.ts
markers: save-chart, remove-chart

## Current code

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
  return enqueue(async () => {
    const { chartId, ...spec } = input;

    // Check 1: chartId validation
    if (chartId !== undefined && !listChartIds(dir).includes(chartId)) {
      throw new ChangeError(400, NO_CHART);
    }

    // Check 2: category validation
    if (spec.category !== undefined) {
      const customCategories = await readDataFile(dir, CATEGORIES_FILE);
      const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
      if (!allCategories.includes(spec.category)) {
        throw new ChangeError(400, NO_CATEGORY);
      }
    }

    // Check 3: merchant validation
    if (spec.merchant !== undefined) {
      const data = await readDataSet(dir);
      const matches = data.transactions.some(t => cleanMerchant(t.merchant) === spec.merchant);
      if (!matches) {
        throw new ChangeError(400, NO_MATCH);
      }
    }

    if (chartId !== undefined) {
      // Replace existing chart
      await writeChart(dir, chartId, spec);
      const chartDataResult = chartData(await readDataSet(dir), spec);
      const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
      return { chartId, hasData };
    }

    // Without chartId: check for existing chart with same spec
    const existingCharts = await listCharts(dir);
    const existingChart = existingCharts.find(c => sameChartSpec(c.spec, spec));
    if (existingChart) {
      const chartDataResult = chartData(await readDataSet(dir), spec);
      const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
      return { chartId: existingChart.id, hasData };
    }

    // Check MAX_CHARTS limit
    if (listChartIds(dir).length >= MAX_CHARTS) {
      throw new ChangeError(400, TOO_MANY_CHARTS);
    }

    // Create new chart
    const newId = randomUUID();
    await writeChart(dir, newId, spec);
    const chartDataResult = chartData(await readDataSet(dir), spec);
    const hasData = chartDataResult.points.some(p => p.cents.some(c => c !== 0));
    return { chartId: newId, hasData };
  });
}
```

### remove-chart

```ts
/**
 * Deletes a chart, inside enqueue. A chartId that is not in listChartIds(dir) (whatever its
 * form, such as "../rules") throws ChangeError 400 NO_CHART and touches nothing.
 */
export function removeChart(dir: string, chartId: string): Promise<void> {
  return enqueue(async () => {
    if (!listChartIds(dir).includes(chartId)) {
      throw new ChangeError(400, NO_CHART);
    }
    deleteChart(dir, chartId);
  });
}
```

## Output

```
charts.ts: TS2339: Property 'includes' does not exist on type 'Promise<string[]>'.
charts.ts: TS2339: Property 'length' does not exist on type 'Promise<string[]>'.
TypeError: listChartIds(...).includes is not a function
```

## Diagnosis

listChartIds is async; its result is used without await in both functions.

## Fix

1. Write `(await listChartIds(dir)).includes(...)` and `(await listChartIds(dir)).length` at all three places.

## Context

`listChartIds(dir): Promise<string[]>` (storage.ts).

## Tests

packages/server/src/charts.test.ts

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
