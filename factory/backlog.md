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

## Email
- [x] Read-only email inboxes for the agent: the user connects one or more Gmail, iCloud, Yahoo or Fastmail inboxes over IMAP with TLS and an app password, and sees each inbox's status in the dashboard. App passwords go in a private file in `~/.config/personalfinapp`, like the Plaid keys; only the server reads them, and they never appear in logs, errors, replies or tool results. The server opens mailboxes read-only and has no code that sends, deletes, moves or marks mail. New MCP tools let the agent search the whole inbox (by text, sender and dates, paged, summaries first) and read one message as plain text. By the user's choice (2026-12-30) the agent may read any message in a connected inbox. The user will connect a separate address used only for receipts, so the dashboard and README must recommend that, warn against connecting a personal inbox, and name who receives what the agent reads. Receipts may be forwarded there from another address, so the sender and date can be the forwarder's. The README gives step-by-step setup for each provider. Email is hostile input: return it as marked untrusted data with long numbers masked, link addresses removed, size limits, and no remote content loaded. The agent can't connect or remove an inbox. Attachments are left out for now. Inbox contents are not saved. Sample mode uses made-up mail, and tests use a fake IMAP server, never a real inbox. Extend the agent restriction tests, the security rules in docs/architecture.md and docs/security-check.md (021-email-inboxes)
- [x] Expenses from email: the agent finds receipts, bills and orders with the email tools and submits each as merchant, amount, date and the email it came from. Code, not the model, checks that the amount appears in that email and compares it with stored transactions by amount and nearby date. One clear match: attach the receipt details to that transaction, without changing its amount, date or the user's label. Several possible matches: the user picks in the dashboard. No match: a suggested expense the user approves, edits or rejects in the dashboard, and nothing counts until then. The same email can't be submitted twice, and refunds and non-USD amounts are never recorded as USD expenses. An approved expense must not be counted twice when its bank transaction arrives in a later sync: detect that and keep only the bank's. Rejected ones aren't suggested again (022-expenses-from-email)
- Skipped 2026-12-30, using Gmail for now: Outlook and Hotmail inboxes: connect with a Microsoft sign-in on Microsoft's own page, using the user's own app registration and the read-only Microsoft Graph `Mail.Read` permission, behind the same email tools, limits and dashboard status as the IMAP inboxes. Tokens are stored like the Plaid access tokens, and an expired sign-in shows as needing a new one. Tests use a fake Microsoft server
