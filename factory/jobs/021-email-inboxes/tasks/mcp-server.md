target: packages/mcp/src/server.ts
markers: register-email-tools

## Functions

```ts
// FACTORY:BEGIN register-email-tools
/**
 * Registers the three email tools on `server`, exactly like the registrations in
 * registerPlanTools (registerTool with { description: DESCRIPTIONS.<tool>, inputSchema,
 * annotations: { readOnlyHint: true }, _meta: RESULT_META } and a handler wrapped in runTool):
 * - get_email_inboxes: emailInboxesInput, fetchReport(dataDir, "email-inboxes", args)
 * - search_email: searchEmailInput, fetchReport(dataDir, "search-email", args)
 * - read_email: readEmailInput, fetchReport(dataDir, "read-email", args)
 * Reads nothing and contacts nothing while registering.
 */
function registerEmailTools(server: McpServer, dataDir: string): void {
  throw new Error("not implemented");
}
// FACTORY:END register-email-tools
```

## Context
registerPlanTools in packages/mcp/src/server.ts is the pattern. emailInboxesInput, searchEmailInput, readEmailInput are already imported; DESCRIPTIONS has the three entries. fetchReport and runTool exist.

## Tests
packages/mcp/src/email-tools.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
