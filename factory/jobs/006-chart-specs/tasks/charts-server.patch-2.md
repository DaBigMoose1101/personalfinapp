target: packages/server/src/charts.ts
markers: remove-chart

## Current code

### remove-chart

```ts
/**
 * Deletes a chart, inside enqueue. A chartId that is not in listChartIds(dir) (whatever its
 * form, such as "../rules") throws ChangeError 400 NO_CHART and touches nothing.
 */
export function removeChart(dir: string, chartId: string): Promise<void> {
  return enqueue(async () => {
    if (!(await listChartIds(dir)).includes(chartId)) {
      throw new ChangeError(400, NO_CHART);
    }
    deleteChart(dir, chartId);
  });
}
```

## Output

```
removeChart > removes the chart: expected [ Array(1) ] to deeply equal [] (the file is still there when removeChart resolves)
```

## Diagnosis

deleteChart is async and is not awaited, so the queued task settles before the file is gone.

## Fix

1. Write `await deleteChart(dir, chartId);`.

## Context

`deleteChart(dir, id): Promise<void>` (storage.ts).

## Tests

packages/server/src/charts.test.ts, describe "removeChart".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
