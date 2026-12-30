# Backlog

One feature per line, as a markdown checkbox. `/factory next` takes the first
unchecked one, ticks it, and appends its job id. Design: `docs/architecture.md`.

## Foundation
- [x] Project skeleton per docs/architecture.md: TypeScript workspaces (shared, server, mcp, web), one start command, one test command, and a localhost-only server showing an empty React dashboard (001-project-skeleton)
- [x] File storage and schemas per docs/architecture.md, with realistic generated sample data covering income, bills, card payments, transfers and debts (002-file-storage-schemas)
- [x] Dashboard showing accounts, a searchable transaction list, and monthly money in and out, using sample data (003-dashboard-sample-data)

## Agent
- [x] MCP server with read tools for accounts, transactions, cash flow, and where money comes from and goes, with all math in shared code (004-mcp-read-tools)
- [x] Expense labeling: MCP tools to label transactions and propose merchant rules, user corrections in the dashboard, and spending by category (005-expense-labeling)
- [x] Chart specs: MCP tools to save and remove charts, drawn by the dashboard and updated live (006-chart-specs)
- [x] Dashboard chat that starts Claude through ACP in agent/, with the process restrictions in the Security section and tests proving it can't read keys or the data directory (007-dashboard-chat)

## Bank data
- [x] Plaid sandbox: connect a bank, sync transactions and liabilities at launch, and a Sync button (008-plaid-sandbox)

## Planner
- [x] Proposals: the agent suggests budgets and goals, and the user approves, edits or rejects them in the dashboard (009-proposals)
- [x] Recurring income and bill detection, and a cash flow forecast with visible assumptions (010-recurring-cash-forecast)
- [x] Daily and weekly spending limits, showing the numbers behind them (011-spending-limits)
- [x] Debt payoff plans comparing highest rate first with smallest balance first (013-debt-payoff-plans)
- [x] Cost-cutting recommendations with estimated monthly savings, based on labeled spending (014-cost-cutting)
- [x] Custom metrics from definition files, proposed by the agent or added by the user, without new code (015-custom-metrics)

## Data in and out
- [x] Export any data set to CSV or Excel, from the dashboard and through an MCP tool (016-data-export)
- [x] Import transactions from CSV, then PDF statements, for banks Plaid can't reach (017-statement-import)

## Real use
- [x] Bank sign-in renewal: detect when Plaid says a connection needs a new sign-in, show its status with a "Sign in again" button in the dashboard, and add MCP tools to check connection status and request a sign-in link. The server makes every Plaid call, the agent never sees keys or access tokens, and the user does the login on Plaid's page (018-bank-sign-in-renewal)
- [x] Production Plaid: separate real data, connection-slot warnings, 730 days of history, and a full security check before the first real bank (019-production-plaid)
- [x] Add Codex, Gemini and Grok as selectable chat agents, each passing the same restriction tests as Claude (020-more-chat-agents: Gemini only; Codex and Grok could not be restricted)
- Skipped 2026-12-29, not wanted: Explore a local model through an ACP-compatible agent
