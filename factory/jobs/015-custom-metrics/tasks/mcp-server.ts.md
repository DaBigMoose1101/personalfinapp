target: packages/mcp/src/server.ts
markers: register-metric-tools

## Functions
```ts
// FACTORY:BEGIN register-metric-tools
/**
 * Registers the two metric tools on `server`, exactly like the registrations in registerPlanTools
 * (registerTool with { description: DESCRIPTIONS.<tool>, inputSchema, annotations, _meta:
 * RESULT_META } and a handler wrapped in runTool):
 * - propose_metric: proposeMetricInput, CHANGES, sendChange(dataDir, "propose-metric", args)
 * - get_metrics: metricsInput, { readOnlyHint: true }, fetchReport(dataDir, "metrics", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerMetricTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}
// FACTORY:END register-metric-tools
```

## Context
registerPlanTools in packages/mcp/src/server.ts is the same pattern; DESCRIPTIONS.propose_metric and DESCRIPTIONS.get_metrics, proposeMetricInput and metricsInput are already there.

## Tests
packages/mcp/src/metrics.test.ts.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). 
