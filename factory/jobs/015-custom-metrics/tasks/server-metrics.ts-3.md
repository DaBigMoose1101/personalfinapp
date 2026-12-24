target: packages/server/src/metrics.ts
markers: add-metric

## Functions
```ts
// FACTORY:BEGIN add-metric
/**
 * Saves a metric the user typed, inside enqueue. In this order:
 * - checkMetricFilters(dir, input);
 * - a saved metric has that name: ChangeError 400 NAME_TAKEN;
 * - checkMetricLimit(saved names, waiting metric proposal names, input.name);
 * - write it with writeMetric under randomUUID().
 * A waiting suggestion with that name stays.
 */
export function addMetric(dir: string, input: AddMetricInput): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END add-metric
```

## Context
Constants, types and imports are at the top of packages/server/src/metrics.ts. packages/server/src/plans.ts (proposeGoal, approveGoal, rejectPlan) and packages/server/src/charts.ts (saveChart, removeChart) are the same patterns. ChangeError(status, message): packages/server/src/labeling.ts. enqueue: packages/server/src/queue.ts. Storage: packages/server/src/storage.ts (listMetrics, writeMetric, deleteMetric, listProposals, writeProposal, deleteProposal, readDataFile, CATEGORIES_FILE). Calls inside enqueue must not call enqueue again.

## Tests
packages/server/src/metrics.test.ts: 'proposeMetric', 'addMetric', and 'compares and sorts definitions'.

## Constraints
proposeMetric in the same file is written and is the model; write only addMetric, in one go. Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
