target: packages/mcp/src/server.ts
markers: run-report, create-mcp-server

## Functions
```ts
/**
 * Runs one tool: fetchReport(dataDir, name, input). Success: { content: [one text block:
 * NOTICE, a newline, then the JSON text] } with no structuredContent. An AppError: { content:
 * [{ type: "text", text: its message }], isError: true }. Any other failure: the same shape with
 * the text "Something went wrong." Never rejects.
 */
async function runReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<CallToolResult> {
  throw new Error("not implemented");
}

/**
 * A new, unconnected McpServer({ name: "personalfinapp", version: "0.0.0" }) with exactly four
 * tools, each registered with registerTool and the config { description: DESCRIPTIONS.<tool>,
 * inputSchema: <the whole zod schema, not its shape>, annotations: { readOnlyHint: true } }:
 * - get_accounts: accountsInput, runReport name "accounts"
 * - list_transactions: transactionsInput, "transactions"
 * - get_cash_flow: cashFlowInput, "cash-flow"
 * - get_money_flow: moneyFlowInput, "money-flow"
 * Each handler returns runReport(dataDir, name, args) with the parsed arguments (the SDK
 * validates them first). Does not read anything or contact the app while being created.
 */
export function createMcpServer(dataDir: string): McpServer {
  throw new Error("not implemented");
}
```

## Context
Top of the file: accountsInput, cashFlowInput, moneyFlowInput, transactionsInput (zod object schemas), McpServer, type CallToolResult, AppError, fetchReport(dataDir, name, input: Record<string, string|number|undefined>): Promise<string>, NOTICE, DESCRIPTIONS.
SDK usage:
```ts
server.registerTool("list_transactions", { description: DESCRIPTIONS.list_transactions, inputSchema: transactionsInput, annotations: { readOnlyHint: true } },
  (args) => runReport(dataDir, "transactions", args));
```

## Tests
packages/mcp/src/server.test.ts and packages/mcp/src/other-failure.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.
No casts.
