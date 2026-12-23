target: packages/mcp/src/server.ts
markers: create-mcp-server

## Functions

### create-mcp-server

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
 * Ten tools in all; three more, registered the same way:
 * - list_charts: listChartsInput, annotations { readOnlyHint: true }, fetchReport name "charts"
 * - save_chart: saveChartInput, annotations SAVES, sendChange name "save-chart"
 * - remove_chart: chartIdInput, annotations REMOVES, sendChange name "remove-chart"
 */
export function createMcpServer(dataDir: string): McpServer {
  throw new Error("not implemented");
}
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

```ts
export function createMcpServer(dataDir: string): McpServer {
  const server = new McpServer({ name: "personalfinapp", version: "0.0.0" }, { instructions: INSTRUCTIONS });
  server.registerTool("get_categories", { description: DESCRIPTIONS.get_categories, inputSchema: categoriesInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "categories", args)));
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
  return server;
}
```

## Context

`listChartsInput`, `saveChartInput`, `chartIdInput` are imported; `SAVES`, `REMOVES` and `DESCRIPTIONS.save_chart / remove_chart / list_charts` are defined above in the target file. `fetchReport(dataDir, name, args)` and `sendChange(dataDir, name, args)` are in app-client.ts. Register them the same way as the existing seven. If the type of `args` does not fit fetchReport for list_charts, pass `{}`.

## Tests

packages/mcp/src/server.test.ts

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

