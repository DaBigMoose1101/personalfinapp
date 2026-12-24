target: packages/server/src/metrics.ts
markers: propose-metric, add-metric

## Functions (current code)
```ts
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
  return enqueue(async () => {
    // 1. Check filters
    await checkMetricFilters(dir, input);

    // 2. Check if a saved metric has the same spec
    const savedMetrics = await listMetrics(dir);
    if (savedMetrics.some((m) => sameMetricSpec(m.spec, input))) {
      throw new ChangeError(400, METRIC_EXISTS);
    }

    // 3. Check if a waiting metric proposal has the same spec
    const proposals = await listProposals(dir);
    const matchingProposal = proposals.find(
      (p) => p.proposal.kind === "metric" && sameMetricSpec(p.proposal.metric, input)
    );
    if (matchingProposal) {
      return { status: WAITING, proposalId: matchingProposal.id };
    }

    // 4. Check limit
    const waitingNames = proposals
      .filter((p) => p.proposal.kind === "metric")
      .map((p) => p.proposal.metric.name);
    const savedNames = savedMetrics.map((m) => m.spec.name);
    checkMetricLimit(savedNames, waitingNames, input.name);

    // 5. Write the new proposal
    const proposalId = randomUUID();
    await writeProposal(dir, proposalId, { kind: "metric", metric: input });

    // 6. Delete other waiting metric proposals with the same name
    for (const p of proposals) {
      if (p.proposal.kind === "metric" && p.proposal.metric.name === input.name && p.id !== proposalId) {
        await deleteProposal(dir, p.id);
      }
    }

    return { status: WAITING, proposalId };
  });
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
  return enqueue(async () => {
    // 1. Check filters
    await checkMetricFilters(dir, input);

    // 2. Check if a saved metric has that name
    const savedMetrics = await listMetrics(dir);
    if (savedMetrics.some((m) => m.spec.name === input.name)) {
      throw new ChangeError(400, NAME_TAKEN);
    }

    // 3. Check limit
    const proposals = await listProposals(dir);
    const waitingNames = proposals
      .filter((p) => p.proposal.kind === "metric")
      .map((p) => p.proposal.metric.name);
    const savedNames = savedMetrics.map((m) => m.spec.name);
    checkMetricLimit(savedNames, waitingNames, input.name);

    // 4. Write the metric
    await writeMetric(dir, randomUUID(), input);
  });
}
// FACTORY:END add-metric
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
Constants, types and imports are at the top of packages/server/src/metrics.ts. packages/server/src/plans.ts (proposeGoal, approveGoal, rejectPlan) and packages/server/src/charts.ts (saveChart, removeChart) are the same patterns. ChangeError(status, message): packages/server/src/labeling.ts. enqueue: packages/server/src/queue.ts. Storage: packages/server/src/storage.ts (listMetrics, writeMetric, deleteMetric, listProposals, writeProposal, deleteProposal, readDataFile, CATEGORIES_FILE). Calls inside enqueue must not call enqueue again.

## Tests
packages/server/src/metrics.test.ts: 'proposeMetric', 'addMetric', and 'compares and sorts definitions'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
