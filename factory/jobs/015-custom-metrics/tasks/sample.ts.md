target: packages/server/src/sample.ts
markers: clear-metrics

## Functions
```ts
// FACTORY:BEGIN clear-metrics
/**
 * Deletes every saved metric of data set directory `dir`: deleteMetric for each id from
 * listMetricIds (so damaged ones too, and no other file).
 */
async function clearMetrics(dir: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END clear-metrics
```

## Context
listMetricIds and deleteMetric are imported from ./storage.ts.

## Tests
packages/server/src/metric-storage.test.ts, last test.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
