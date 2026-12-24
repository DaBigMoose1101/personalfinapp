target: packages/server/src/change-api.ts
markers: apply-metric-change

## Functions
```ts
// FACTORY:BEGIN apply-metric-change
/**
 * The five metric routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/agent/propose-metric  proposeMetricInput  proposeMetric(dir, result.data)
 *     /api/metrics/add           addMetricInput      addMetric(dir, result.data)
 *     /api/metrics/approve       proposalIdInput     approveMetric(dir, result.data.id)
 *     /api/metrics/reject        proposalIdInput     rejectMetric(dir, result.data.id)
 *     /api/metrics/remove        metricIdInput       removeMetric(dir, result.data.id)
 * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the
 * others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not caught
 * here; applyChange handles them.
 */
async function applyMetricChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}
// FACTORY:END apply-metric-change
```

## Context
applyDebtChange and applyPlanChange in packages/server/src/change-api.ts are the same pattern. invalidReply, readOverview, the schemas and the functions of ./metrics.ts are already imported or defined there.

## Tests
packages/server/src/metrics-http.test.ts.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
