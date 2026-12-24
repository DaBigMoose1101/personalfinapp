target: packages/mcp/src/server.ts
markers: register-plan-tools

## Functions

```ts
// FACTORY:BEGIN register-plan-tools
/**
 * Registers the three plan tools on `server`, exactly like the registrations in createMcpServer
 * below (registerTool with { description: DESCRIPTIONS.<tool>, inputSchema, annotations,
 * _meta: RESULT_META } and a handler wrapped in runTool):
 * - propose_budget: proposeBudgetInput, CHANGES, sendChange(dataDir, "propose-budget", args)
 * - propose_goal: proposeGoalInput, CHANGES, sendChange(dataDir, "propose-goal", args)
 * - get_plans: plansInput, { readOnlyHint: true }, fetchReport(dataDir, "plans", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerPlanTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}
// FACTORY:END register-plan-tools
```

## Context

- createMcpServer in the same file shows the registerTool calls. DESCRIPTIONS, CHANGES, RESULT_META, runTool, sendChange, fetchReport and the three input schemas are all in scope.

## Tests

packages/mcp/src/server.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
