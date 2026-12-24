target: packages/server/src/metrics.ts
markers: approve-metric, read-metrics

## Functions (current code)
```ts
// FACTORY:BEGIN approve-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" (never build a path from
 * the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write the proposal's definition
 * with writeMetric over the first metric of listMetrics(dir) with the same name, else under
 * randomUUID(); then delete the proposal.
 */
export function approveMetric(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === id && p.proposal.kind === "metric",
    );

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const savedMetrics = await listMetrics(dir);
    const existing = savedMetrics.find((m) => m.spec.name === found.proposal.metric.name);
    const metricId = existing ? existing.id : randomUUID();
    await writeMetric(dir, metricId, found.proposal.metric);

    await deleteProposal(dir, id);
  });
}
// FACTORY:END approve-metric
// FACTORY:BEGIN read-metrics
/**
 * The two metric lists of an Overview, from listMetrics(dir) and listProposals(dir) (kind
 * "metric"). `data` holds effective labels. metrics: { id, spec, result: metricResult(data, spec) };
 * metricProposals: { id, spec: proposal.metric, result, replaces: whether a saved metric has that
 * name }. Both in sortMetrics order. Exactly those keys. Writes nothing; storage errors pass
 * through.
 */
export async function readMetrics(dir: string, data: DataSet): Promise<Pick<Overview, "metrics" | "metricProposals">> {
  const savedMetrics = await listMetrics(dir);
  const proposals = await listProposals(dir);
  const metricProposals = proposals.filter((p) => p.proposal.kind === "metric");

  const savedNames = new Set(savedMetrics.map((m) => m.spec.name));

  const metrics = sortMetrics(
    savedMetrics.map((m) => ({
      id: m.id,
      spec: m.spec,
      result: metricResult(data, m.spec),
    })),
  );

  const metricProposalsWithReplaces = sortMetrics(
    metricProposals.map((p) => ({
      id: p.id,
      spec: p.proposal.metric,
      result: metricResult(data, p.proposal.metric),
      replaces: savedNames.has(p.proposal.metric.name),
    })),
  );

  return { metrics, metricProposals: metricProposalsWithReplaces };
}
// FACTORY:END read-metrics
```

## Output
```
error TS2339: Property 'metric' does not exist on type '{ kind: "rule"; ... } | { kind: "budget"; ... } | { kind: "goal"; ... } | { ... }'.
```

## Diagnosis and fixes
Tests pass; only the type check fails, because find/filter on listProposals does not narrow the union.
1. Use flatMap, which narrows: const x = proposals.flatMap(({ id, proposal }) => (proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []));
2. Then use x[i].metric (for names: x.map((p) => p.metric.name); in approve-metric, find in x by id).
Do not use casts or any. Keep behaviour identical.

## Context
Constants, types and imports are at the top of packages/server/src/metrics.ts. packages/server/src/plans.ts (proposeGoal, approveGoal, rejectPlan) and packages/server/src/charts.ts (saveChart, removeChart) are the same patterns. ChangeError(status, message): packages/server/src/labeling.ts. enqueue: packages/server/src/queue.ts. Storage: packages/server/src/storage.ts (listMetrics, writeMetric, deleteMetric, listProposals, writeProposal, deleteProposal, readDataFile, CATEGORIES_FILE). Calls inside enqueue must not call enqueue again. metricResult and formatMetricValue: packages/shared/src/metrics.ts. readDataSet: packages/server/src/overview.ts. Overview types: packages/shared/src/overview.ts (OverviewMetric, OverviewMetricProposal). The other functions of packages/server/src/metrics.ts are written.

## Tests
packages/server/src/metrics.test.ts: 'approve, reject and remove' and 'reading'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
