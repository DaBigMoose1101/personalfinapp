# patch server-metrics.ts.patch-2

target: packages/server/src/metrics.ts
markers: approve-metric, read-metrics

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two functions in `packages/server/src/metrics.ts`: `approve-metric` and `read-metrics`.
The issue is that TypeScript can't narrow the union type of `proposal` from `listProposals(dir)`, so accessing `p.proposal.kind` and then `p.proposal.metric` causes a type error.

The fix instructions say:
1. Use `flatMap` to narrow the union:
   `const x = proposals.flatMap(({ id, proposal }) => (proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []));`
2. Then use `x[i].metric` for names and `find` in `x` by `id`.

Let's look at `approve-metric` current code:
```ts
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
```

Applying the fix to `approve-metric`:
```ts
export function approveMetric(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const metrics = proposals.flatMap(({ id, proposal }) =>
      proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
    );
    const found = metrics.find((m) => m.id === id);

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const savedMetrics = await listMetrics(dir);
    const existing = savedMetrics.find((m) => m.spec.name === found.metric.name);
    const metricId = existing ? existing.id : randomUUID();
    await writeMetric(dir, metricId, found.metric);

    await deleteProposal(dir, id);
  });
}
```

Let's look at `read-metrics` current code:
```ts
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
```

Applying the fix to `read-metrics`:
```ts
export async function readMetrics(dir: string, data: DataSet): Promise<Pick<Overview, "metrics" | "metricProposals">> {
  const savedMetrics = await listMetrics(dir);
  const proposals = await listProposals(dir);
  const metrics = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
  );

  const savedNames = new Set(savedMetrics.map((m) => m.spec.name));

  const sortedMetrics = sortMetrics(
    savedMetrics.map((m) => ({
      id: m.id,
      spec: m.spec,
      result: metricResult(data, m.spec),
    })),
  );

  const metricProposalsWithReplaces = sortMetrics(
    metrics.map((p) => ({
      id: p.id,
      spec: p.metric,
      result: metricResult(data, p.metric),
      replaces: savedNames.has(p.metric.name),
    })),
  );

  return { metrics: sortedMetrics, metricProposals: metricProposalsWithReplaces };
}
```
Wait, in `read-metrics`, the variable name `metrics` was used for proposals. I'll rename it to `metricProposalsList` or just keep it as `metrics` but it might shadow the return key. Let's use `metricProposalsList`.
Actually, the original code had `const metricProposals = proposals.filter(...)`. I'll just replace that line with the flatMap.
```ts
  const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
  );
```
Then use `proposalMetrics` in the map.

Let's verify the exact code for `read-metrics`:
```ts
export async function readMetrics(dir: string, data: DataSet): Promise<Pick<Overview, "metrics" | "metricProposals">> {
  const savedMetrics = await listMetrics(dir);
  const proposals = await listProposals(dir);
  const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
  );

  const savedNames = new Set(savedMetrics.map((m) => m.spec.name));

  const metrics = sortMetrics(
    savedMetrics.map((m) => ({
      id: m.id,
      spec: m.spec,
      result: metricResult(data, m.spec),
    })),
  );

  const metricProposalsWithReplaces = sortMetrics(
    proposalMetrics.map((p) => ({
      id: p.id,
      spec: p.metric,
      result: metricResult(data, p.metric),
      replaces: savedNames.has(p.metric.name),
    })),
  );

  return { metrics, metricProposals: metricProposalsWithReplaces };
}
```

Wait, `readMetrics` returns `Promise<Pick<Overview, "metrics" | "metricProposals">>`. The original code had `export async function readMetrics`. I will keep the signature exactly.

Let's double check the `approve-metric` fix.
```ts
export function approveMetric(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
      proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
    );
    const found = proposalMetrics.find((m) => m.id === id);

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const savedMetrics = await listMetrics(dir);
    const existing = savedMetrics.find((m) => m.spec.name === found.metric.name);
    const metricId = existing ? existing.id : randomUUID();
    await writeMetric(dir, metricId, found.metric);

    await deleteProposal(dir, id);
  });
}
```

This matches the instructions perfectly.
I will write both functions.

Let's check the exact markers: `approve-metric`, `read-metrics`.
I will produce the code for each.

One minor thing: `proposalMetrics` vs `metrics` in `read-metrics`. The original code used `metricProposals`. I'll stick to `metricProposals` or `proposalMetrics`. The instruction says "Then use x[i].metric (for names: x.map((p) => p.metric.name); in approve-metric, find in x by id)." It doesn't specify variable names, just the pattern. I'll use `proposalMetrics` to be safe.

Wait, in `read-metrics`, the original code:
```ts
  const metricProposals = proposals.filter((p) => p.proposal.kind === "metric");
```
I'll replace it with:
```ts
  const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
  );
```
And update the subsequent usage.

Let's assemble the full functions carefully.

`approve-metric`:
```ts
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" (never build a path from
 * the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write the proposal's definition
 * with writeMetric over the first metric of listMetrics(dir) with the same name, else under
 * randomUUID(); then delete the proposal.
 */
export function approveMetric(dir: string, id

### Tool write_function

```
{"marker":"approve-metric","code":"/**\n * Inside enqueue: finds `id` among listProposals(dir) with kind \"metric\" (never build a path from\n * the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write the proposal's definition\n * with writeMetric over the first metric of listMetrics(dir) with the same name, else under\n * randomUUID(); then delete the proposal.\n */\nexport function approveMetric(dir: string, id: string): Promise<void> {\n  return enqueue(async () => {\n    const proposals = await listProposals(dir);\n    const proposalMetrics = proposals.flatMap(({ id, proposal }) =>\n      proposal.kind === \"metric\" ? [{ id, metric: proposal.metric }] : []\n    );\n    const found = proposalMetrics.find((m) => m.id === id);\n\n    if (!found) {\n      throw new ChangeError(404, NO_PROPOSAL);\n    }\n\n    const savedMetrics = await listMetrics(dir);\n    const existing = savedMetrics.find((m) => m.spec.name === found.metric.name);\n    const metricId = existing ? existing.id : randomUUID();\n    await writeMetric(dir, metricId, found.metric);\n\n    await deleteProposal(dir, id);\n  });\n}"}
```

→

```
OK: wrote 26 lines between the approve-metric markers; still to write: read-metrics
```

### Tool write_function

```
{"marker":"read-metrics","code":"/**\n * The two metric lists of an Overview, from listMetrics(dir) and listProposals(dir) (kind\n * \"metric\"). `data` holds effective labels. metrics: { id, spec, result: metricResult(data, spec) };\n * metricProposals: { id, spec: proposal.metric, result, replaces: whether a saved metric has that\n * name }. Both in sortMetrics order. Exactly those keys. Writes nothing; storage errors pass\n * through.\n */\nexport async function readMetrics(dir: string, data: DataSet): Promise<Pick<Overview, \"metrics\" | \"metricProposals\">> {\n  const savedMetrics = await listMetrics(dir);\n  const proposals = await listProposals(dir);\n  const proposalMetrics = proposals.flatMap(({ id, proposal }) =>\n    proposal.kind === \"metric\" ? [{ id, metric: proposal.metric }] : []\n  );\n\n  const savedNames = new Set(savedMetrics.map((m) => m.spec.name));\n\n  const metrics = sortMetrics(\n    savedMetrics.map((m) => ({\n      id: m.id,\n      spec: m.spec,\n      result: metricResult(data, m.spec),\n    })),\n  );\n\n  const metricProposalsWithReplaces = sortMetrics(\n    proposalMetrics.map((p) => ({\n      id: p.id,\n      spec: p.metric,\n      result: metricResult(data, p.metric),\n      replaces: savedNames.has(p.metric.name),\n    })),\n  );\n\n  return { metrics, metricProposals: metricProposalsWithReplaces };\n}"}
```

→

```
OK: wrote 35 lines between the read-metrics markers; all functions written
```

## Stopped: every marker written
