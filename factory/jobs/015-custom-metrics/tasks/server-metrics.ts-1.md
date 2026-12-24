target: packages/server/src/metrics.ts
markers: same-metric-spec, sort-metrics, check-metric-filters, check-metric-limit, propose-metric, add-metric

## Functions
```ts
// FACTORY:BEGIN same-metric-spec
/**
 * Whether two definitions are identical: the same name, operation, of, ratioTo, groupBy, months,
 * fullMonths, category and merchant (a missing optional field equals an undefined one). Key order
 * does not matter.
 */
export function sameMetricSpec(a: MetricSpec, b: MetricSpec): boolean {
  throw new Error("not implemented");
}
// FACTORY:END same-metric-spec

// FACTORY:BEGIN sort-metrics
/**
 * A new array sorted by spec.name, then id, both ascending with plain < (not localeCompare).
 * Does not change its input.
 */
export function sortMetrics<T extends { id: string; spec: MetricSpec }>(items: readonly T[]): T[] {
  throw new Error("not implemented");
}
// FACTORY:END sort-metrics

// FACTORY:BEGIN check-metric-filters
/**
 * The two shared checks of a new definition, in this order, each throwing ChangeError 400 and
 * writing nothing:
 * 1. spec.category given and neither in CATEGORIES nor in the stored CATEGORIES_FILE: NO_CATEGORY;
 * 2. spec.merchant given and no transaction of readDataSet(dir) has
 *    cleanMerchant(merchant) === spec.merchant: NO_MATCH.
 */
async function checkMetricFilters(dir: string, spec: MetricSpec): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END check-metric-filters

// FACTORY:BEGIN check-metric-limit
/**
 * Throws ChangeError(400, TOO_MANY_METRICS) when `name` is in neither list and the distinct names
 * of `saved` and `waiting` together already number MAX_METRICS or more. Else returns.
 */
function checkMetricLimit(saved: string[], waiting: string[], name: string): void {
  throw new Error("not implemented");
}
// FACTORY:END check-metric-limit

// FACTORY:BEGIN propose-metric
/**
 * Saves a suggested metric, inside enqueue. The input is already validated and is the definition.
 * Never writes under metrics/. In this order:
 * - checkMetricFilters(dir, input);
 * - a saved metric (listMetrics) is sameMetricSpec: ChangeError 400 METRIC_EXISTS;
 * - a waiting metric proposal (listProposals, kind "metric") has a sameMetricSpec definition:
 *   resolve with its id, writing nothing;
 * - checkMetricLimit(saved names, waiting metric proposal names, input.name);
 * - else write { kind: "metric", metric: input } under randomUUID() with writeProposal, and only
 *   then delete every other waiting metric proposal with that name.
 * Resolves to { status: WAITING, proposalId }.
 */
export function proposeMetric(dir: string, input: ProposeMetricInput): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
  throw new Error("not implemented");
}
// FACTORY:END propose-metric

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
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
