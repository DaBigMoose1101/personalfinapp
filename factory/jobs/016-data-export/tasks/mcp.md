target: packages/mcp/src/server.ts
markers: register-export-tools

## Functions

```ts
// FACTORY:BEGIN register-export-tools
/**
 * Registers the export tool on `server`, exactly like the registrations in registerPlanTools
 * (registerTool with { description: DESCRIPTIONS.export_data, inputSchema: exportInput,
 * annotations: SAVES, _meta: RESULT_META } and a handler wrapped in runTool):
 * - export_data: sendChange(dataDir, "export-data", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerExportTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}
// FACTORY:END register-export-tools
```

## Context
- registerPlanTools in the same file is the exact pattern. SAVES, RESULT_META, DESCRIPTIONS.export_data, exportInput, runTool and sendChange are all there.

## Tests
packages/mcp/src/export.test.ts.

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
