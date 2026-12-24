target: packages/server/src/metrics.ts
markers: approve-metric, reject-metric, remove-metric

## Functions
```ts
// FACTORY:BEGIN approve-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" (never build a path from
 * the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write the proposal's definition
 * with writeMetric over the first metric of listMetrics(dir) with the same name, else under
 * randomUUID(); then delete the proposal.
 */
export function approveMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END approve-metric
// FACTORY:BEGIN reject-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" and deletes that
 * proposal. Any other id (unknown, "../rules", another kind's): ChangeError 404 NO_PROPOSAL,
 * touching no file.
 */
export function rejectMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END reject-metric
// FACTORY:BEGIN remove-metric
/**
 * Inside enqueue: `id` not in listMetricIds(dir) (whatever its form, such as "../rules"):
 * ChangeError 404 NO_METRIC, touching nothing. Else deleteMetric.
 */
export function removeMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END remove-metric
```

## Context
Constants, types and imports are at the top of packages/server/src/metrics.ts. packages/server/src/plans.ts (proposeGoal, approveGoal, rejectPlan) and packages/server/src/charts.ts (saveChart, removeChart) are the same patterns. ChangeError(status, message): packages/server/src/labeling.ts. enqueue: packages/server/src/queue.ts. Storage: packages/server/src/storage.ts (listMetrics, writeMetric, deleteMetric, listProposals, writeProposal, deleteProposal, readDataFile, CATEGORIES_FILE). Calls inside enqueue must not call enqueue again. metricResult and formatMetricValue: packages/shared/src/metrics.ts. readDataSet: packages/server/src/overview.ts. Overview types: packages/shared/src/overview.ts (OverviewMetric, OverviewMetricProposal). The other functions of packages/server/src/metrics.ts are written.

## Tests
packages/server/src/metrics.test.ts: 'approve, reject and remove' and 'reading'.

## Constraints
The stubs are pasted above and the types are at the top of the target file; write the bodies without reading more than you need. Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
