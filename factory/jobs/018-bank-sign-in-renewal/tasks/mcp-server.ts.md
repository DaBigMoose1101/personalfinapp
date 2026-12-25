target: packages/mcp/src/server.ts
markers: register-bank-tools

## Functions
```ts
// FACTORY:BEGIN register-bank-tools
/**
 * Registers the two bank tools on `server`, exactly like the registrations in registerPlanTools
 * (registerTool with { description: DESCRIPTIONS.<tool>, inputSchema, annotations, _meta:
 * RESULT_META } and a handler wrapped in runTool):
 * - get_bank_connections: inputSchema z.strictObject({}) (the accountsInput pattern: use
 *   bankConnectionsInput), { readOnlyHint: true }, fetchReport(dataDir, "bank-connections", args)
 * - request_bank_sign_in: signInInput, CHANGES, sendChange(dataDir, "bank-sign-in", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerBankTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}
// FACTORY:END register-bank-tools
```

## Context
In the same file: `registerPlanTools` is the model; `DESCRIPTIONS`, `CHANGES`, `RESULT_META`, `runTool`. `bankConnectionsInput`, `signInInput`, `fetchReport`, `sendChange` are already imported.

## Tests
packages/mcp/src/bank-tools.test.ts.

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.
- Use bankConnectionsInput (z is not imported).
