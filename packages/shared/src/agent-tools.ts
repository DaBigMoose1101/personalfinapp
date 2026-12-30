// The names of the MCP server's tools. No imports: the dashboard uses these too.

export const AGENT_TOOL_NAMES = [
  "get_categories",
  "get_accounts",
  "list_transactions",
  "get_cash_flow",
  "get_money_flow",
  "label_transactions",
  "propose_merchant_rule",
  "list_charts",
  "save_chart",
  "remove_chart",
  "propose_budget",
  "propose_goal",
  "get_plans",
  "get_forecast",
  "get_spending_limit",
  "get_debt_payoff",
  "get_cost_cuts",
  "propose_metric",
  "get_metrics",
  "export_data",
  "get_bank_connections",
  "get_email_inboxes",
  "search_email",
  "read_email",
  "submit_receipt",
] as const;

export type AgentToolName = (typeof AGENT_TOOL_NAMES)[number];
