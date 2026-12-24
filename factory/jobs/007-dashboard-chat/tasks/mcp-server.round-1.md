target: packages/mcp/src/server.ts
markers: create-mcp-server

## Functions
```ts
// FACTORY:BEGIN create-mcp-server
/**
 * A new, unconnected McpServer({ name: "personalfinapp", version: "0.0.0" }, { instructions: INSTRUCTIONS }) with exactly ten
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
 * Every tool's config also has _meta: RESULT_META, so that Claude Code gives the model the whole
 * result and never saves it to a file of its own.
 * The chart tools, registered the same way:
 * - list_charts: listChartsInput, annotations { readOnlyHint: true }, fetchReport name "charts"
 * - save_chart: saveChartInput, annotations SAVES, sendChange name "save-chart"
 * - remove_chart: chartIdInput, annotations REMOVES, sendChange name "remove-chart"
 */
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
  server.registerTool("list_charts", { description: DESCRIPTIONS.list_charts, inputSchema: listChartsInput, annotations: { readOnlyHint: true } },
    (args) => runTool(() => fetchReport(dataDir, "charts", args)));
  server.registerTool("save_chart", { description: DESCRIPTIONS.save_chart, inputSchema: saveChartInput, annotations: SAVES },
    (args) => runTool(() => sendChange(dataDir, "save-chart", args)));
  server.registerTool("remove_chart", { description: DESCRIPTIONS.remove_chart, inputSchema: chartIdInput, annotations: REMOVES },
    (args) => runTool(() => sendChange(dataDir, "remove-chart", args)));
  return server;
}
// FACTORY:END create-mcp-server
```

## Output
```
x lists exactly AGENT_TOOL_NAMES: tool._meta is undefined, expected { 'anthropic/maxResultSizeChars': 500000 }
```

## Diagnosis and fixes
1. Add `_meta: RESULT_META` to the config object of all ten registerTool calls. Change nothing else.

## Context
RESULT_META is a constant already declared above in the same file.

## Tests
packages/mcp/src/tool-names.test.ts; packages/server/src/agent-restrictions.test.ts 'keeps ... out of files'.

## Constraints
Keep all other behaviour, and follow the doc comments, which are updated. No new functions at module level, no new imports, no `any`.
