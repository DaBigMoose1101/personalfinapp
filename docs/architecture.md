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
Email provider ◄── local server (IMAP over TLS, read-only)
```

## Decisions

| Topic | Decision |
|---|---|
| Language | TypeScript everywhere: server, MCP server, React + Vite dashboard, shared types |
| Storage | JSON and JSONL files, no database |
| Agent interface | MCP tools over stdio. Any MCP-capable agent can use them |
| Chat | The app starts a CLI agent using the Agent Client Protocol (ACP). Terminal use works too |
| Agents | Claude and Gemini. Codex and Grok are left out until they can be restricted to our tools; local models later |
| Math | Always done by code, never by the model |
| Charts | Tools save chart specs as JSON; React draws them. Agents never write UI code |
| Agent changes | Labels and charts apply directly. Budgets, goals and metrics are proposals the user approves |
| Sync | At launch, plus a Sync button |
| Email | Read-only IMAP with app passwords, for receipt inboxes; no message body is stored; a submitted receipt keeps its subject and arrival time |
| Scope | One user, USD, US banks: checking, savings, credit cards, loans. No investments yet |

## Parts

- **`packages/shared`**: data schemas and all money math, as pure tested functions.
- **`packages/server`**: the only process that holds Plaid keys or email app passwords, or
  writes the data directory. Serves the dashboard, syncs Plaid, reads the inboxes, runs the chat
  bridge.
- **`packages/mcp`**: a thin stdio MCP server that calls the local server. It holds no
  bank credentials. If the app isn't running, tools say so clearly.
- **`packages/web`**: the React dashboard, three pages: Home (`/`), Analysis (`/analysis`) and
  Account (`/account`). The addresses are paths, not `#` addresses, because the hash carries the
  launch token. The list is `shared/src/pages.ts`; the server answers each with `index.html`, and
  anything else that isn't a file is a 404. All three pages are always mounted, and the ones not
  shown are `hidden`: unmounting would lose the chat, half-typed forms, the search and a chosen
  statement, and would stop polling.
- **`agent/`**: the agent's working folder. `AGENTS.md` has the instructions and
  `CLAUDE.md` imports it, so every agent gets the same ones. `.claude/settings.json` denies the
  built-in shell, file, web and subagent tools and turns off hooks, also for Claude started there
  in a terminal. It doesn't restrict other agents.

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
  categories.json                 # the user's own categories, in the order created
  budgets.json  goals.json
  email-receipts.json             # receipts the agent submitted from email
  debt-inputs.json                # extra payment and missing debt terms the user typed
  metrics/<id>.json               # metric definitions
  charts/<id>.json                # chart specs
  proposals/<id>.json             # agent suggestions awaiting approval
  exports/<data set>.<csv|xlsx>   # files the agent exported
```

`agent-session.json` sits beside the data sets, not inside one. The app writes it at launch,
readable only by the user, so the MCP server can find the running app. Its token opens only
`/api/agent/`. The app removes it on exit, unless a later launch has replaced it.

- A chart is `charts/<uuid>.json` (at most 20), holding only what to draw:
  `{ "title", "type": "bar"|"line", "show": ["in"|"out"|"net"], "groupBy": "month"|"category"|"merchant",
  "months": 1-36, "category"?, "merchant"? }`. A line chart is by month; a category chart shows
  `out`; a merchant chart shows `in` or `out`. The numbers are computed from the data each time
  it is read, over the newest `months` months that have data.
- The dashboard's chart form saves with `POST /api/charts/save` (a chart spec, plus `chartId` to
  replace one; the dashboard's token only, and the reply is the overview) and removes with
  `POST /api/charts/remove`. The form's preview, and the adjustable money in and out chart, are
  computed in the browser from the overview by the same shared code (`charts.ts`), with no
  request. The server still checks and computes whatever is saved.
- The app keeps a revision number in memory, starting at 1, that goes up after every queued
  change. The dashboard polls `GET /api/revision` every 2 seconds while visible and reloads the
  overview when the number differs; an older overview than the one shown is ignored. Changes
  made by another process (`npm run sample-data`) don't raise it.
- Money is integer cents. Outflow is negative, inflow positive; convert Plaid's opposite
  sign at the boundary. Dates are calendar dates, `YYYY-MM-DD`.
- Writes are atomic: write a temporary file, then rename.
- Categories are the built-in list plus the ones the user creates in the dashboard (1 to 40
  characters, at most 50, never reusing a built-in name). The user's own count as spending:
  only the built-in `transfer`, `card_payment` and `loan_payment` are left out of money in
  and out. The agent can't create categories. A category that doesn't exist is refused when a
  label, rule or suggestion is written.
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
- `budgets.json` maps a category to its monthly limit in cents: `{ "dining": 45000 }`. Never
  `income`, `transfer`, `card_payment` or `loan_payment`.
- `goals.json` maps a goal's name (1 to 60 characters) to
  `{ "targetCents": 500000, "targetDate": "2027-06-01" }`; the date may be `null`. Amounts in both
  files are 1 to 1,000,000,000 cents.
- The other two kinds of proposal are `{ "kind": "budget", "category", "limitCents" }` and
  `{ "kind": "goal", "name", "targetCents", "targetDate" }`. A new one replaces the waiting one
  for the same category or name. Approving writes the plan with the amount and date the user
  sent, which may differ from the suggestion, and deletes the file. At most 20 goal names, approved
  and waiting together.
- `debt-inputs.json` is `{ "extraCents", "terms": [{ "accountId", "aprPercent", "minimumPaymentCents" }] }`.
  Amounts are 0 to 1,000,000,000 cents, rates 0 to 100 or `null`, one entry per account. It is apart
  from `liabilities.json` because a bank sync rewrites that file. Only the dashboard writes it
  (`POST /api/debts/extra` and `/api/debts/terms`).
- A metric is `metrics/<uuid>.json`, holding only its definition: `{ "name": 1-60 characters,
  "operation": "sum" | "average" | "count" | "ratio" | "change", "of": "in" | "out" | "net",
  "ratioTo"?: "in" | "out", "groupBy": "none" | "month" | "category" | "merchant", "months": 1-36,
  "fullMonths": boolean, "category"?, "merchant"? }`. `ratioTo` is for `ratio` only. `average` and
  `change` can't be grouped by month, only `out` by category, and only `in` or `out` by merchant.
- A metric's months are those of the cash flow over all the data, less the earliest and newest when
  `fullMonths`; `change` needs twice `months` of them. An average is per month, a ratio divides by
  all money in or out of the period (of the month, when by month) as a percent with one decimal, and
  a change also gives a percent of the earlier total. A ratio or percent with a divisor of 0 or less
  is not available. Lists show 10 groups and combine the rest.
- A suggested metric is a proposal `{ "kind": "metric", "metric": <definition> }`. A new one
  replaces the waiting one with that name; approving replaces the saved metric with that name. At
  most 20 names, saved and waiting together. The dashboard adds with `POST /api/metrics/add` and
  has `/approve`, `/reject` and `/remove` there too.
- When a pending transaction posts under a new id, its label carries over.
- An import adds rows from a CSV or PDF statement, only to accounts made by import. Ids are
  `import-account-<uuid>` for the account and `import-<uuid>-<n>` for its transactions, where the
  uuid is the import's. `merchant` is the description, or `null` if empty. Saving again with the
  same uuid replaces that import's rows. The statement file is not kept.
- An export is one whole data set (`transactions`, `accounts`, `debts`, `cash-flow`, `spending`,
  `budgets`, `goals` or `rules`) as CSV or Excel, built from the data when asked. The dashboard
  downloads it (`GET /api/export?dataSet=&format=`); the agent has the app write it to
  `exports/<data set>.<format>` (`POST /api/agent/export-data`), replacing an earlier one, so
  there are at most 16 files. Folders are 0700 and files 0600. The agent's reply holds only the
  data set, format, relative file name and row count. Bank text is cleaned as for the agent,
  ids are left out, and money is exact decimal text from integer cents. In CSV, text that could
  run as a formula gets a leading `'`; Excel text is stored as inline strings, so no formula is
  ever written. `npm run sample-data` leaves `exports/` alone.

- `email-receipts.json` is a list, in submission order, of `{ "id", "inboxId", "messageId",
  "fingerprint", "subject", "receivedAt", "merchant", "amountCents", "date", "mentionsRefund",
  "status": "open" | "approved" | "attached" | "rejected", "transactionId", "declinedIds" }`.
  `fingerprint` is the sha256 of the raw arrival time, sender, subject and body, so the same email is
  refused again even from a reconnected inbox. The body is not stored.
- **Storage decision:** approved receipts are not written to `transactions/`, which only syncs and
  imports change. Reading adds them as transactions `email-expense-<id>` of the account
  `email-receipts`, so labels, rules and reports include them; code that writes bank files reads
  without them. An attached receipt adds only details to its bank transaction. A settling step, run
  after every receipt change, sync and import, matches receipts (the same amount, from 5 days before
  to 10 days after), follows pending to posted and moves labels. Reports that treat the newest
  transaction as today (forecast, spending limit, cost cuts, debt payoff) leave out expenses outside
  the bank data's dates.

## Agent tools

| Kind | Examples |
|---|---|
| Read | categories and the user's earlier choices, accounts, transactions, cash flow, where money comes from and goes, debts, forecast, spending limit, places to cut costs |
| Apply directly | label transactions, save or remove a chart |
| Propose | budget, goal, labeling rule, metric |
| Export | write CSV or Excel to an exports folder |
| Receipts | submit one receipt from email (`submit_receipt`); no tool approves, rejects, picks or unmatches |
| Banks | how fresh the stored data is and which banks need a new sign-in (`get_bank_connections`), from memory, with no Plaid call |
| Email | list the connected inboxes, search one, read one message (`get_email_inboxes`, `search_email`, `read_email`), all read-only |

**Categorizing:** the agent first reads the categories and what the user chose before for
each merchant (their own labels and approved rules, never the agent's labels). Code decides
what that history says: the rule, or else the only category the user has used; if the user
used several and there is no rule, it is a conflict. The agent follows that answer, labels
other transactions only when it is sure from what it already knows, and otherwise leaves them
unlabeled and asks the user in the conversation, grouped by merchant. Nothing is looked up on
the web, and there is no list of questions in the dashboard.

Results are compact and paged; summaries come before raw rows, to save tokens and limit
what is shared.

**Metrics** are files describing filters, grouping, and a fixed set of operations (sum,
average, count, ratio, change over time). New ones need no code, and they never contain
executable code.

## Chat

The server holds one conversation in memory and runs the chosen agent over ACP, started on the
first message: Claude with `@agentclientprotocol/claude-agent-acp`, or Gemini with
`@google/gemini-cli --acp`. Both are exact-version dependencies of `packages/server`. What differs
between agents is in `agent-profiles.ts`. These routes need
the dashboard's token, and each replies with the conversation:

| Route | Body |
|---|---|
| `GET /api/chat` | none |
| `POST /api/chat/send` | `{ text, agent }`: 1 to 4000 characters, and the agent the sender's tab shows; 409, nothing sent, if it isn't the chosen one |
| `POST /api/chat/stop` | `{}` |
| `POST /api/chat/new` | `{}` |
| `POST /api/chat/agent` | `{ agent: "claude" \| "gemini" }`, only with no conversation |

The dashboard polls 500 ms after each reply while the agent is working. The server keeps the newest
200 messages, at most 100,000 characters each. Agent error details are never shown or logged.

The restrictions of each agent are tested against its real program in
`agent-restrictions.test.ts`. For both: the process runs in its own process group, which closing the
chat or the app ends; it gets an allowlisted environment (no `PLAID_*`, `FINAPP_*`, `NODE_OPTIONS`
or another provider's key); the client offers no file or terminal methods; a space is added after
`@` (except after a letter or digit) and `Message: ` put before text starting, after any
whitespace, with `/` (for Gemini `/` or `$`, both of which it runs as commands); and the only MCP
server is ours.

Claude:

- The process is `node` running the installed adapter, in `agent/`.
- The session has no built-in tools, project settings only, one MCP server, and no saved transcript. The permission mode is set to
  `default`, because the adapter would otherwise take the user's.
- Permission requests are allowed only once each, and only for the twenty-five tool names (`get_categories`, `get_accounts`,
  `list_transactions`, `get_cash_flow`, `get_money_flow`, `label_transactions`,
  `propose_merchant_rule`, `list_charts`, `save_chart`, `remove_chart`, `propose_budget`,
  `propose_goal`, `get_plans`, `get_forecast`, `get_spending_limit`, `get_debt_payoff`, `get_cost_cuts`, `propose_metric`, `get_metrics`, `export_data`, `get_bank_connections`, `get_email_inboxes`, `search_email`, `read_email`, `submit_receipt`), read from
  the adapter's metadata and never from the title.
- All `CLAUDE.md` loading is off, since Claude would also read those in parent folders, the
  user's `~/.claude/CLAUDE.md` among them. `agent/AGENTS.md` goes into the system prompt.
- Claude Code attaches files for `@path` and runs `/commands` in user messages, hence the changes
  to the text above.
- Remote Control is turned off.
- Claude Code writes a large tool result to a file under the home folder, even with no saved
  transcript. Each tool declares `anthropic/maxResultSizeChars: 500000`, so results stay in memory
  and the model gets all of them.

Gemini (CLI 0.74.1, `GEMINI_API_KEY` only):

- It doesn't run in `agent/`, because it reads files in parent folders. Each process gets a new
  folder in the temporary directory, mode 0700, with `home/`, `tmp/` and `work/`; `HOME`,
  `GEMINI_CLI_HOME` and `TMPDIR` point there. It is deleted after the process group ends. A SIGKILL
  of the app can leave it behind.
- A policy file denies every tool and allows ours by exact name, so the built-in tools aren't
  offered and ours need no permission. The client refuses every permission request.
- Settings turn off parent-folder context lookup, updates, usage statistics, telemetry, hooks,
  skills, subagents and the shortening of large results, and redirect the system settings paths.
  An empty `work/.gemini/.env` is needed too: Gemini otherwise loads a `.gemini/.env` from any
  folder above, which could redirect the API address.
- `agent/AGENTS.md` is the private home's context file.
- Tool names are read from the call id, never from the title.
- The conversation, tool results included, is saved in `home/.gemini/tmp/work/chats/` while the
  process runs; there is no setting to stop it.

**Left out.** Codex (`codex-acp` 2.18.0 with Codex 0.180.0) offers `list_mcp_resources`,
`list_mcp_resource_templates` and `read_mcp_resource` whenever an MCP server is configured, and no
setting removes them. Grok (CLI 1.0.122) never offers MCP tools to the model directly, only through
its `search_tool` and `use_tool`.

There is no operating system sandbox: the processes run as the user, so a flaw in Claude Code or
Gemini CLI itself isn't covered.

## Import

The browser reads CSV; for PDF the server only turns the file into text lines, and code shared
with the dashboard (`statement.ts`) reads the rows. These routes accept only `POST`, need the
dashboard's token (the agent has no import tool and its token is refused), and reply `no-store`:

| Route | Body | Reply |
|---|---|---|
| `POST /api/import/pdf` | the PDF, at most 10 MiB | `{ "lines": [...] }`; writes nothing |
| `POST /api/import/save` | `{ importId, account, rows }`, at most 2 MiB, 1 to 5,000 rows | the overview |
| `POST /api/import/remove` | `{ importId }` | the overview |

`account` is `{ "kind": "existing", "id", "balanceCents": n | null }` or
`{ "kind": "new", "name", "institution", "type", "balanceCents" }`. Saving and removing run in the
change queue and read everything before the first write. Removing deletes the labels, then the
account if it is left empty, then the transactions.

A PDF is read by `unpdf` (PDF.js without native modules) in a worker thread with an empty
environment, a 512 MB heap limit, a 20 second time limit and at most 100 pages. PDF.js inflates
streams into buffers outside that heap, so the worker is also stopped when the whole process has
grown by more than 1 GB. That is checked every 50 ms, so a hostile file can overshoot it briefly.
The limits are there to stop a bad file from hanging or exhausting the app; the worker is not a
security sandbox.

## Banks

`FINAPP_DATA_SET` is `sample` (the default), `sandbox` or `production`. Only the two Plaid sets
read Plaid files or contact Plaid; in sample mode the bank routes are 404. What differs between
them is in `plaid-environment.ts`, and `app-banks.ts` builds the banks from it:

| | `sandbox` | `production` |
|---|---|---|
| Plaid address | `https://sandbox.plaid.com` | `https://production.plaid.com` |
| Secret in `.env` | `PLAID_SECRET` | `PLAID_PRODUCTION_SECRET` |
| Items file | `plaid-items.sandbox.json` | `plaid-items.production.json` |
| Slots file | none | `plaid-slots.production.json` |

A set never falls back to the other's secret. These routes need the dashboard's token, and each
replies with the bank state (never a token), which includes `slots: { used, limit: 10 }`, or
`null` in the sandbox:

| Route | Body |
|---|---|
| `GET /api/banks` | none |
| `POST /api/banks/connect` | `{}` |
| `POST /api/banks/cancel` | `{}` |
| `POST /api/banks/sync` | `{}` |
| `POST /api/banks/sign-in` | `{ "bankId" }` |

The agent has one route of its own, which needs the agent's token:

| Route | Body | Reply |
|---|---|---|
| `GET /api/agent/bank-connections` | none | `{ available, status, setup, banks: [{ needsSignIn, lastSyncedAt, problem, untrusted: { name } }] }` |

It makes no Plaid call and never includes a bank id, a link or the slots. In sample mode it
replies `available: false`. The agent has no route that signs in, connects or syncs.

The files with secrets are in `~/.config/personalfinapp`, outside the data directory: `.env` with
the keys, which the user creates with mode 600, and one items file per Plaid set with each bank's
access token. The slots file holds `{ usedAt, institution }` entries and no token. The app writes
both with mode 600, and before reading either checks that no other user has any access
(`checkPrivateFile`). Such a file, or a damaged one, becomes the setup message: nothing is
requested or written.

**Slots.** Plaid's Trial plan allows 10 production connections for good. When Plaid's page reports
success, the app first appends to the slots file, before it exchanges the token or compares banks.
The file is only appended to; if it can't be written the slot is counted in memory and the user is
told. A renewal uses no slot. The count shown is the larger of the recorded slots and the connected
banks, and Plaid's own dashboard has the true one.

**Removing what isn't kept.** A bank that is already connected is exchanged only to be removed
with `/item/remove`, and so is one whose token can't be saved. Closing the app doesn't cancel the
removal. If it fails, the user is told to revoke access at `my.plaid.com`.

**Connecting** uses Plaid Hosted Link: Plaid's page opens in its own tab, so no Plaid script runs
in the dashboard and the Content-Security-Policy stays strict. The server asks
`/link/token/get` every 2 seconds, for at most 30 minutes, then exchanges the public token.

**Signing in again.** Each bank's sync first asks `/item/get`. `ITEM_LOGIN_REQUIRED`, from there
or from any later call of the sync, marks the bank as needing a sign-in, in memory only (the
launch sync finds it again); a successful sync clears the mark. A renewal uses Hosted Link in
update mode, with the bank's access token and no products. When Plaid's page is finished,
successfully or not, nothing is exchanged or saved: the app syncs that bank from its stored
cursor, and the result decides whether the sign-in worked.

**Syncing** reads accounts, `/transactions/sync` and liabilities, then writes labels,
transactions, accounts and debts, and last the sync state, so repeating an interrupted sync
repairs it. Plaid's categories are used only for moves between the user's accounts (card
payments, loan payments and transfers). They are stored as agent labels, which the agent, a rule
or the user can replace.

## Email

Every data set has the email part (`email.ts`). Sample mode uses `sample-mail.ts`, made-up mail
for one inbox, and reads no file and opens no connection. The other two use `imap-source.ts`.
Both implement the interface in `mail-source.ts`, whose results are raw and are cleaned in
`email-api.ts` before they leave the server.

| File | Holds |
|---|---|
| `shared/src/email.ts`, `email-text.ts` | the providers and state; cleaning of email text |
| `server/src/email-files.ts` | `~/.config/personalfinapp/email-inboxes.<sandbox\|production>.json`, mode 0600: `[{ id, provider, address, password }]`, at most 5 |
| `server/src/imap-source.ts`, `mime-text.ts` | IMAP; choosing, decoding and converting a message's text parts |
| `server/src/email.ts`, `app-email.ts`, `email-api.ts` | the inboxes, their statuses, and the routes |
| `web/src/email.ts`, `EmailSection.tsx` | the "Email" section, on the Account page |

| Route | Token | Body or query | Reply |
|---|---|---|---|
| `GET /api/email` | dashboard | none | `{ sample, checking, setup, inboxes }` |
| `POST /api/email/connect` | dashboard | `{ provider, address, password }` | the same |
| `POST /api/email/check` | dashboard | `{}` | the same |
| `POST /api/email/remove` | dashboard | `{ inboxId }` | the same |
| `GET /api/agent/email-inboxes` | agent | none | `{ sample, setup, inboxes: [{ inboxId, name, status, checkedAt }] }` |
| `GET /api/agent/search-email` | agent | `inboxId, text?, sender?, from?, to?, limit?, offset?` | `{ total, nextOffset, messages }` |
| `GET /api/agent/read-email` | agent | `inboxId, messageId` | one message |
| `POST /api/agent/submit-receipt` | agent | `{ inboxId, messageId, merchant, amount, date }` | `{ result, mentionsRefund, possibleDuplicate }` |
| `POST /api/receipts/approve` | dashboard | `{ id, merchant, amount, date }` | overview |
| `POST /api/receipts/reject`, `/unmatch` | dashboard | `{ id }` | overview |
| `POST /api/receipts/attach` | dashboard | `{ id, transactionId }` | overview |

Each `search_email` message says `submitted`. `shared/src/receipt-check.ts` checks amount,
currency and refund wording on the cleaned text; `shared/src/receipts.ts` matches and settles;
`server/src/receipts.ts` makes the changes; `web/src/ReceiptsSection.tsx` is "Receipts to review", on the Home page.

The hosts are fixed (`imap.gmail.com`, `imap.mail.me.com`, `imap.mail.yahoo.com`,
`imap.fastmail.com`, port 993, TLS from the first byte, certificate checked); no request or
environment variable can name one. Each operation opens its own connection, opens `INBOX` with
`EXAMINE`, fetches with `BODY.PEEK` and closes, within 8 seconds, at most 3 at once per inbox.
Only text parts are fetched (at most 10, 20 levels, 512 KiB), never an attachment or attached
message. HTML becomes text without images, styles, scripts or link addresses, and nothing is ever
requested from an address in a message. The text given to the agent has links and long numbers
masked and is at most 20,000 characters; sender, subject and body are inside `untrusted`. The
inbox is checked at each launch and on "Check"; statuses are kept in memory.

## Planning rules

- **Transfers:** moves between the user's own accounts, including credit card payments,
  are not income or spending. A card purchase counts once, on the day it is made.
- **Forecast:** current balances plus detected recurring income and bills, plus typical
  variable spending. Always show the assumptions. The rules are in
  `packages/shared/src/forecast.ts`, with the detection limits as named constants:
  - Recurring items are computed from the transactions on each read; nothing is stored. An item
    repeats weekly, every two weeks, twice a month or monthly, has at most one odd amount among its
    newest six, and is dropped once it is overdue past a grace period.
  - `asOf` is the newest transaction date, not the clock, so the forecast matches the balances.
  - The forecast covers checking plus savings for 90 days. Card purchases reduce cash on the day
    they are made, so card payments are ignored and existing card debt isn't paid off. Loan
    payments count as bills (unlike in money in and out); loan accounts and transfers are ignored.
  - Other spending is the daily average of what isn't recurring over up to the last 90 days. Income
    that doesn't recur is left out.
- **Debt payoff:** compare highest-rate-first with smallest-balance-first, using Plaid's
  rates and minimums. Ask the user for any the lender doesn't supply. The code is
  `packages/shared/src/debt-payoff.ts`:
  - Debts are card and loan accounts that owe money. Each term is the lender's if it supplies one
    (0 included), else the user's. A debt missing either is left out of both plans and named.
  - The monthly total is the included minimums plus the extra payment (default 0), and stays the
    same, so a paid-off debt's minimum moves to the next one.
  - The order is fixed at the start: by rate descending then balance, or by balance ascending then
    rate descending; ties go by account id.
  - Each month every unpaid debt gains a twelfth of its yearly rate (rounded to the cent), is paid
    its minimum, and what remains goes to debts in order. Months count from the month after `asOf`,
    the newest transaction date.
  - A plan is left out if a debt is unpaid after 600 months or a balance passes $100,000,000.
  - Assumptions shown: no new purchases or fees; rates and minimums stay as now; interest once a
    month; freed payments move on; income isn't checked against the payments.
- **Cost cuts:** code, not the model, works out where costs could be cut; nothing is stored. The
  code is `packages/shared/src/cost-cuts.ts`:
  - `asOf` is the newest transaction date. The months compared are the newest three full calendar
    months after the earliest transaction's month and before `asOf`'s; with fewer than two, only
    subscriptions are listed.
  - Every recurring payment labeled `subscriptions` is listed with its monthly amount; yearly ones
    aren't found.
  - `dining`, `shopping` and `entertainment` compare the monthly average with the user's own lowest
    month. A category is skipped if that month is 0 or less, or the saving is under $5.00.
  - Fees are listed at their monthly average, as avoidable completely.
  - A subscription's transactions don't count again in a category. Unlabeled spending is averaged
    and reported, never guessed at.
  - Housing, utilities, insurance, groceries, transport, health, travel, interest, `other` and the
    user's own categories are left out.
- **Spending limit** (a first version, expected to change; keep it in one function):

  ```
  left    = expected income − bills − debt payments − savings − already spent
            (all for the current calendar month)
  per day = left ÷ days left in the month, counting asOf
  per week = per day × the smaller of 7 and those days
  ```

  If `left` is negative, the limit is 0 and the shortfall is shown. Each result lists the
  numbers behind it. The code is `packages/shared/src/spending-limit.ts`:
  - `asOf` is the newest transaction date, not the clock. Recurring items are those of the
    forecast.
  - The period is the calendar month of `asOf`, so each monthly bill is taken off once. Nothing
    left over is carried into the next month. Bills due in the next month's first 7 days are
    stated, not taken off.
  - Expected income is all recurring income received or still expected in the month. Bills are
    recurring payments, and debt payments are loan payments only (card purchases already count
    when made). Amounts that happened are actual; those to come are the usual ones.
  - Savings are regular transfers into savings accounts, not goals. Already spent is what isn't
    recurring since the month began, minus card refunds.
  - This week's budget (`weekly-budget.ts`) uses the same numbers for the Monday to Sunday week of
    the computer's date, keeping only the days in that date's month:
    `budget = floor(max(0, left at the start of the week) ÷ days left in the month then) × days
    covered`, and `remaining = budget − spent on those days`. Left at the start is the month's
    income, minus bills, debt and savings, minus what was spent before the week. The week follows
    the clock, while recurring items are still detected as of the newest transaction date, so an
    old sync doesn't make a paycheck look ended. The shortfall is the whole month's as of now.

## Security

Cloud AI providers will see whatever the agent reads, including merchants and amounts.

**The agent has no access to the bank account**, in every data set. It reads only what the server
has already pulled from Plaid and stored, plus what the user imported or entered in the app. It
never gets a key, token, bank login or Plaid link, and nothing it calls contacts Plaid or changes
a bank connection. This covers the app's tools, its server and the chat it starts, not an agent
the user gives shell or file access to (rule 5). [security-check.md](security-check.md) records
how this and the rules below were checked.

1. **Keys:** Plaid credentials come from `~/.config/personalfinapp/.env`, readable only
   by the user. Bank access tokens are stored beside it, not in the data directory. Only
   the server reads either. Email app passwords are in files beside them, mode 0600, in plain text,
   read only by the server. An app password allows more than reading; only the app's code is
   read-only. Nothing secret appears in logs, errors, or tool results.
2. **Masking:** tools never return account numbers, tokens, or the account holder's identity. The
   exception is email text, which can contain the user's name and addresses; long numbers and
   link addresses in it are masked.
3. **No money movement:** never request Plaid's Transfer or Auth products.
4. **Agent process:** started with a minimal environment without Plaid keys, with no shell, file
   or web tools, in `agent/` (Claude) or a new private folder (Gemini, which reads parent folders
   and gets `agent/AGENTS.md`) (see Chat). The bridge also
   rejects permission requests for anything but our MCP tools. ACP does not require agents to
   ask, so each supported agent needs a test proving it can't read the keys, the email inbox files
   or the data directory; if one can't be restricted, sandbox it.
5. **Terminal use:** an agent the user starts has whatever access the user gives it. Our
   docs must say so and recommend starting it in `agent/`.
6. **Separate rights:** the server listens on 127.0.0.1 only, checks Host and Origin, and
   needs a per-launch token. The agent's token can read, set labels, suggest rules, budgets, goals
   and metrics, save and remove charts, and write exports. It can't add, approve, reject or remove metrics,
   approve or reject other proposals, remove budgets or goals, change the debt payoff inputs, connect, sync or sign in to banks, connect, check or remove email inboxes, or change settings. With email it can
   only list, search, read and submit a receipt; it can't approve, reject, attach or unmatch one, and
   a submitted receipt counts as an expense only once the user approves it.
7. **Untrusted text:** bank descriptions and emails may contain instructions. Tools return them as
   marked data, the dashboard escapes them, and exports neutralize spreadsheet formulas. Uploaded
   PDFs are parsed in a limited worker (see Import).
8. **Development:** the factory's agents use only sample or Plaid sandbox data, and never contact
   Plaid's production address or a real email inbox.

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

- How the spending limit should treat irregular income and bills that come less than monthly.
  Irregular income is left out, and such bills count only once paid
- Whether data files need encryption beyond the computer's own disk encryption
