target: packages/server/src/charts.ts
markers: save-chart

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
 * The data is read with readDataSet(dir) exactly once, before anything is written, and hasData
 * is computed from it before writing: a failed call (such as a damaged data file) never leaves a
 * chart written. With a chartId, that chart is replaced (writeChart), even if its file is damaged. Without
 * one: if a chart of listCharts(dir) is sameChartSpec as the new spec, its id is used and
 * nothing is written; else if listChartIds(dir) already has MAX_CHARTS or more:
 * TOO_MANY_CHARTS (400); else it is written under randomUUID(). Resolves to that id and
 * hasData: whether any cents value in chartData(data, spec).points is not 0.
 */
export function saveChart(dir: string, input: SaveChartInput): Promise<{ chartId: string; hasData: boolean }> {
  return enqueue(async () => {
    const { chartId, ...spec } = input;

    // Check 1: chartId validation
    if (chartId !== undefined && !(await listChartIds(dir)).includes(chartId)) {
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
    if ((await listChartIds(dir)).length >= MAX_CHARTS) {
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

## Output

```
charts.test.ts > writes nothing when accounts.json / labels.json / rules.json / transactions/2026-02.jsonl is damaged: FAIL (the chart file was created or overwritten although the call rejected)
```

## Diagnosis

With no merchant filter the data is first read after writeChart, so a damaged data file makes the call fail after the chart was already written. The hasData computation is also copied three times.

## Fix

1. After the chart id and category checks, call `const data = await readDataSet(dir);` exactly once, before any write.
2. Use `data` for the merchant check.
3. Right after it, compute `const hasData = chartData(data, spec).points.some((p) => p.cents.some((c) => c !== 0));` once, and use it in all three returns. Remove the other readDataSet and chartData calls.
4. Keep every await and the order of the checks.

## Context

`readDataSet(dir)` (overview.ts), `chartData(data, spec)` (shared charts).

## Tests

packages/server/src/charts.test.ts, describe "saveChart".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
