target: packages/server/src/storage.ts
markers: list-metric-ids, list-metrics, write-metric, delete-metric

## Functions
```ts
// FACTORY:BEGIN list-metric-ids
/**
 * The ids of the saved metrics in data set directory `dir`, sorted: every entry of <dir>/metrics
 * named <id>.json where <id> matches PROPOSAL_ID. Exactly the rules of listChartIds: other names
 * and directories are ignored, files are not opened, a missing directory gives [], other file
 * system errors pass through.
 */
export async function listMetricIds(dir: string): Promise<string[]> {
  throw new Error("not implemented");
}
// FACTORY:END list-metric-ids

// FACTORY:BEGIN list-metrics
/**
 * The saved metrics, in listMetricIds order. Each metrics/<id>.json is read with readDataFile and
 * a DataFile named "metrics/<id>.json" whose schema is metricSpecSchema.nullable() and whose
 * empty() gives null, so a file that disappears after the listing is skipped and a damaged one
 * rejects with DataFileError. Like listCharts.
 */
export async function listMetrics(dir: string): Promise<{ id: string; spec: MetricSpec }[]> {
  throw new Error("not implemented");
}
// FACTORY:END list-metrics

// FACTORY:BEGIN write-metric
/**
 * Writes <dir>/metrics/<id>.json with writeDataFile (name "metrics/<id>.json", schema
 * metricSpecSchema). If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad metric id")
 * before touching the disk. Like writeChart.
 */
export async function writeMetric(dir: string, id: string, spec: MetricSpec): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END write-metric

// FACTORY:BEGIN delete-metric
/**
 * Removes <dir>/metrics/<id>.json. A missing file is fine; other file system errors pass through.
 * If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad metric id") before touching
 * the disk. Like deleteChart.
 */
export async function deleteMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END delete-metric
```

## Context
In packages/server/src/storage.ts: PROPOSAL_ID, readDataFile, writeDataFile, DataFile, and listChartIds, listCharts, writeChart, deleteChart, which these copy with the directory 'metrics' and metricSpecSchema.

## Tests
packages/server/src/metric-storage.test.ts (the first four tests).

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
