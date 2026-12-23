target: packages/mcp/src/server.ts
markers: run-tool, create-mcp-server

## Functions
```ts
/**
 * Runs one tool by awaiting `request()`, which resolves to the app's JSON text. Success:
 * { content: [one text block: NOTICE, a newline, then the JSON text] } with no
 * structuredContent. An AppError: { content: [{ type: "text", text: its message }], isError:
 * true }. Any other failure: the same shape with the text "Something went wrong." Never rejects.
 */
async function runTool(request: () => Promise<string>): Promise<CallToolResult> {
  throw new Error("not implemented");
}
// 
/**
 * A new, unconnected McpServer({ name: "personalfinapp", version: "0.0.0" }) with exactly six
 * tools, each registered with registerTool and the config { description: DESCRIPTIONS.<tool>,
 * inputSchema: <the whole zod schema, not its shape>, annotations }.
 * Read tools, annotations { readOnlyHint: true }, handler runTool(() => fetchReport(dataDir,
 * <name>, args)):
 * - get_accounts: accountsInput, "accounts"
 * - list_transactions: transactionsInput, "transactions"
 * - get_cash_flow: cashFlowInput, "cash-flow"
 * - get_money_flow: moneyFlowInput, "money-flow"
 * Changing tools, annotations CHANGES, handler runTool(() => sendChange(dataDir, <name>, args)):
 * - label_transactions: labelTransactionsInput, "label-transactions"
 * - propose_merchant_rule: proposeRuleInput, "propose-rule"
 * The SDK validates the arguments first. Does not read anything or contact the app while being
 * created.
 */
export function createMcpServer(dataDir: string): McpServer {
  throw new Error("not implemented");
}
// ```

## Context
NOTICE, DESCRIPTIONS, CHANGES are in this file. AppError, fetchReport(dataDir, name, input), sendChange(dataDir, name, body): packages/mcp/src/app-client.ts. Schemas: packages/shared/src/agent-inputs.ts. Previous versions, for the style (runReport is replaced by runTool):
```ts
async function runReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<CallToolResult> {
  try {
    const jsonText = await fetchReport(dataDir, name, input);
    return { content: [{ type: "text", text: `${NOTICE}\n${jsonText}` }] };
  } catch (error) {
    if (error instanceof AppError) {
      return { content: [{ type: "text", text: error.message }], isError: true };
    }
    return { content: [{ type: "text", text: "Something went wrong." }], isError: true };
  }
}
export function createMcpServer(dataDir: string): McpServer {
  const server = new McpServer({ name: "personalfinapp", version: "0.0.0" });
  server.registerTool("get_accounts", { description: DESCRIPTIONS.get_accounts, inputSchema: accountsInput, annotations: { readOnlyHint: true } },
    (args) => runReport(dataDir, "accounts", args));
  server.registerTool("list_transactions", { description: DESCRIPTIONS.list_transactions, inputSchema: transactionsInput, annotations: { readOnlyHint: true } },
    (args) => runReport(dataDir, "transactions", args));
  server.registerTool("get_cash_flow", { description: DESCRIPTIONS.get_cash_flow, inputSchema: cashFlowInput, annotations: { readOnlyHint: true } },
    (args) => runReport(dataDir, "cash-flow", args));
  server.registerTool("get_money_flow", { description: DESCRIPTIONS.get_money_flow, inputSchema: moneyFlowInput, annotations: { readOnlyHint: true } },
    (args) => runReport(dataDir, "money-flow", args));
  return server;
}
```

## Tests
packages/mcp/src/server.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

