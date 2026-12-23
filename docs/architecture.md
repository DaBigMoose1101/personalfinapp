# Architecture

A personal finance tracker and planner that runs on one person's computer. It reads
bank data through Plaid, stores it in plain files, and lets an AI agent label spending,
build charts, and suggest plans. **It can never move money.**

```
Plaid ◄──► local server ◄──► data directory (JSON files)
              ▲   ▲   ▲
              │   │   └── React dashboard (charts, approvals, chat box)
              │   └────── chat bridge (ACP) ──► CLI agent started by the app ─┐
              └────────── MCP server (stdio) ◄────────────────────────────────┤
                                             ◄── same agent in your terminal ─┘
```

## Decisions

| Topic | Decision |
|---|---|
| Language | TypeScript everywhere: server, MCP server, React + Vite dashboard, shared types |
| Storage | JSON and JSONL files, no database |
| Agent interface | MCP tools over stdio. Any MCP-capable agent can use them |
| Chat | The app starts a CLI agent using the Agent Client Protocol (ACP). Terminal use works too |
| Agents | Claude first. Then Codex, Gemini and Grok; local models later |
| Math | Always done by code, never by the model |
| Charts | Tools save chart specs as JSON; React draws them. Agents never write UI code |
| Agent changes | Labels and charts apply directly. Budgets, goals and metrics are proposals the user approves |
| Sync | At launch, plus a Sync button |
| Scope | One user, USD, US banks: checking, savings, credit cards, loans. No investments yet |

## Parts

- **`packages/shared`**: data schemas and all money math, as pure tested functions.
- **`packages/server`**: the only process that holds Plaid keys or writes the data
  directory. Serves the dashboard, syncs Plaid, runs the chat bridge.
- **`packages/mcp`**: a thin stdio MCP server that calls the local server. It holds no
  bank credentials. If the app isn't running, tools say so clearly.
- **`packages/web`**: the React dashboard.
- **`agent/`**: the agent's working folder. `AGENTS.md` has the instructions and
  `CLAUDE.md` imports it, so every agent gets the same ones.

One command starts everything.

## Data directory

Outside the repo, so it can't be committed. Default `~/.local/share/personalfinapp/`,
overridable with `FINAPP_DATA_DIR`. Sample, sandbox and production data never mix.

```
agent-session.json                # while the app runs: its port and the agent's token
<sample|sandbox|production>/
  accounts.json            liabilities.json         sync-state.json
  transactions/2026-12.jsonl      # bank records, changed only by sync or import
  labels.json                     # transaction id → category, who set it
  rules.json                      # merchant → category
  budgets.json  goals.json  recurring.json
  metrics/<id>.json               # metric definitions
  charts/<id>.json                # chart specs
  proposals/<id>.json             # agent suggestions awaiting approval
```

`agent-session.json` sits beside the data sets, not inside one. The app writes it at launch,
readable only by the user, so the MCP server can find the running app. Its token opens only
`/api/agent/`. The app removes it on exit, unless a later launch has replaced it.

- Money is integer cents. Outflow is negative, inflow positive; convert Plaid's opposite
  sign at the boundary. Dates are calendar dates, `YYYY-MM-DD`.
- Writes are atomic: write a temporary file, then rename.
- Labels live apart from bank records. The category of a transaction is the first of: the
  user's own label, an approved rule for its merchant, the agent's label, none. A user's label
  always beats the agent's.
- Rules are applied when data is read and never written into `labels.json`, so removing a rule
  brings back what was there before. A rule's key is the merchant after the same cleaning the
  agent sees (control characters removed, long numbers masked, cut to length); it matches the
  whole text, including letter case. A transaction without a merchant matches no rule.
- A proposed rule is `proposals/<uuid>.json`, where the lowercase UUID is its id:
  `{ "kind": "rule", "merchant": "...", "category": "..." }`. Approving it writes the rule to
  `rules.json` and deletes the file; rejecting it only deletes the file.
- When a pending transaction posts under a new id, its label carries over.

## Agent tools

| Kind | Examples |
|---|---|
| Read | accounts, transactions, cash flow, where money comes from and goes, debts, forecast |
| Apply directly | label transactions, save or remove a chart |
| Look up | which business a merchant name is (off until the user sets up a search service) |
| Propose | budget, goal, labeling rule, metric, place to cut costs |
| Export | write CSV or Excel to an exports folder |

**Categorizing:** the agent first looks up the business behind each merchant. If it is still
unclear what a transaction was for, it leaves it unlabeled and asks the user in the
conversation, grouping questions by merchant. There is no list of questions in the dashboard.

**Merchant lookup** is the one thing the app sends to a third party besides the bank connection.
The local server does it, only when `FINAPP_LOOKUP_URL` is set. It accepts only a merchant name
that is already in the transactions, so the agent can't send text of its own. It never sends a
transaction's amount, date, account or description. It also removes email addresses, and
amounts, dates and account numbers found inside the name; short numbers that look like part of
a name can remain. A failed lookup is reported to the agent and, as a cause without names or
addresses, in the app's terminal. Each name is sent at most once while the app runs. Results are untrusted text:
cleaned, shortened, without links, and marked as data.

Results are compact and paged; summaries come before raw rows, to save tokens and limit
what is shared.

**Metrics** are files describing filters, grouping, and a fixed set of operations (sum,
average, count, ratio, change over time). New ones need no code, and they never contain
executable code.

## Planning rules

- **Transfers:** moves between the user's own accounts, including credit card payments,
  are not income or spending. A card purchase counts once, on the day it is made.
- **Forecast:** current balances plus detected recurring income and bills, plus typical
  variable spending. Always show the assumptions.
- **Debt payoff:** compare highest-rate-first with smallest-balance-first, using Plaid's
  rates and minimums. Ask the user for any the lender doesn't supply.
- **Spending limit** (a first version, expected to change; keep it in one function):

  ```
  left    = expected income − bills − debt payments − savings − already spent
            (all for the current pay period)
  per day = left ÷ days until next payday
  per week = per day × the smaller of 7 and days until next payday
  ```

  If `left` is negative, the limit is 0 and the shortfall is shown. Each result lists the
  numbers behind it.

## Security

Cloud AI providers will see whatever the agent reads, including merchants and amounts.

1. **Keys:** Plaid credentials come from `~/.config/personalfinapp/.env`, readable only
   by the user. Bank access tokens are stored beside it, not in the data directory. Only
   the server reads either. Nothing secret appears in logs, errors, or tool results.
2. **Masking:** tools never return account numbers, tokens, or the account holder's identity.
3. **No money movement:** never request Plaid's Transfer or Auth products.
4. **Agent process:** started with a minimal environment without Plaid keys, in `agent/`,
   with shell, file and web tools turned off in that agent's own settings. Its only way to reach
   the web is the merchant lookup above, through the app. The bridge also
   rejects permission requests for anything but our MCP tools. ACP does not require agents to
   ask, so each supported agent needs a test proving it can't read the keys or data
   directory; if one can't be restricted, sandbox it.
5. **Terminal use:** an agent the user starts has whatever access the user gives it. Our
   docs must say so and recommend starting it in `agent/`.
6. **Separate rights:** the server listens on 127.0.0.1 only, checks Host and Origin, and
   needs a per-launch token. The agent's token can read, set labels, suggest rules and look up merchants. It can't
   approve proposals, connect banks, or change settings.
7. **Untrusted text:** bank descriptions may contain instructions. Tools return them as
   marked data, the dashboard escapes them, and exports neutralize spreadsheet formulas.
8. **Development:** the factory's agents use only sample or Plaid sandbox data.

## Plaid notes

- Trial plan: 10 production connections in total. Removing one does **not** free its
  slot, so the UI must warn before connecting or removing a real bank.
- Request 730 days of history on first connection. The default is 90, and it can't be
  changed later without using another slot.
- Use Transactions (`/transactions/sync`) and Liabilities. Skip Statements: coverage is
  limited to some banks and deposit accounts. CSV or PDF import is the fallback.
- Plaid normally checks banks one to four times a day. Launch sync collects what Plaid
  has; the Sync button also calls `/transactions/refresh`, which is billed per request on
  paid plans.
- Production redirect URIs must be HTTPS. Desktop web Link works without one, using a pop-up.

## Open questions

- How the spending limit should treat irregular income and money set aside for later bills
- Whether data files need encryption beyond the computer's own disk encryption
