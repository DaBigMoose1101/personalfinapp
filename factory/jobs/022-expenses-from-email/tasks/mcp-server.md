target: packages/mcp/src/server.ts
markers: register-receipt-tools

## Functions
```ts
/**
 * Registers the receipt tool on `server`, exactly like the registrations in registerPlanTools
 * (registerTool with { description: DESCRIPTIONS.submit_receipt, inputSchema: submitReceiptInput,
 * annotations: CHANGES, _meta: RESULT_META } and a handler wrapped in runTool):
 * - submit_receipt: sendChange(dataDir, "submit-receipt", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerReceiptTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}

```
## Context
See registerExportTools in packages/mcp/src/server.ts. submitReceiptInput, CHANGES, DESCRIPTIONS.submit_receipt, RESULT_META, runTool and sendChange are already there.

## Tests
packages/mcp/src/receipt-tools.test.ts

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
