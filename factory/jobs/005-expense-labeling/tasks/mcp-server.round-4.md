target: packages/mcp/src/server.ts
markers: create-mcp-server

## Functions
```ts
/**
 * A new, unconnected McpServer({ name: "personalfinapp", version: "0.0.0" }, { instructions: INSTRUCTIONS }) with exactly seven
 * tools, each registered with registerTool and the config { description: DESCRIPTIONS.<tool>,
 * inputSchema: <the whole zod schema, not its shape>, annotations }.
 * Read tools, annotations { readOnlyHint: true }, handler runTool(() => fetchReport(dataDir,
 * <name>, args)):
 * - get_categories: categoriesInput, "categories"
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
```

## Context
INSTRUCTIONS, DESCRIPTIONS, CHANGES are in this file. categoriesInput: packages/shared/src/agent-inputs.ts.
Previous body of create-mcp-server (change only what the doc comment now adds):
```ts
export function createMcpServer(dataDir: string): McpServer {
  const server = new McpServer({ name: "personalfinapp", version: "0.0.0" }, { instructions: INSTRUCTIONS });
  server.registerTool("get_accounts", { description: DESCRIPTIONS.get_accounts, inputSchema: accountsInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "accounts", args)));
  server.registerTool("list_transactions", { description: DESCRIPTIONS.list_transactions, inputSchema: transactionsInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "transactions", args)));
  server.registerTool("get_cash_flow", { description: DESCRIPTIONS.get_cash_flow, inputSchema: cashFlowInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "cash-flow", args)));
  server.registerTool("get_money_flow", { description: DESCRIPTIONS.get_money_flow, inputSchema: moneyFlowInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "money-flow", args)));
  server.registerTool("label_transactions", { description: DESCRIPTIONS.label_transactions, inputSchema: labelTransactionsInput, annotations: CHANGES },
    (args) => runTool(() => sendChange(dataDir, "label-transactions", args)));
  server.registerTool("propose_merchant_rule", { description: DESCRIPTIONS.propose_merchant_rule, inputSchema: proposeRuleInput, annotations: CHANGES },
    (args) => runTool(() => sendChange(dataDir, "propose-rule", args)));
  server.registerTool("lookup_merchant", { description: DESCRIPTIONS.lookup_merchant, inputSchema: lookupMerchantInput, annotations: LOOKUP },
    (args) => runTool(() => sendChange(dataDir, "lookup-merchant", args)));
  return server;
}

```


## Tests
packages/mcp/src/server.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

