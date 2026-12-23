Personal financial app starts here

Tracker and planner that runs locally, with an AI agent working through MCP tools.
Read [docs/architecture.md](docs/architecture.md) before designing or changing anything.

## Development

TypeScript in npm workspaces: a React and Vite dashboard served by a small server built on
Node's `http` module. Node runs the server's TypeScript directly, so only the dashboard has a
build step.

Needs Node 22.18 or newer (and the npm that comes with it).

```sh
npm ci        # install
npm run sample-data  # write a year of made-up finances (resets the sample set)
npm start     # build the dashboard, serve it, and print its address
npm test      # type check, then run the tests
```

Run `npm run sample-data` first, then `npm start`, and open the full link it prints, including
the part after `#`. The link changes at each launch and gives access to the data, so don't share
it. The dashboard shows only the sample set.

The server listens only on this computer, at `http://127.0.0.1:4827` by default. Set
`FINAPP_PORT` to a number from 1024 to 65535 to use another port, for example
`FINAPP_PORT=5000 npm start`. Stop it with Ctrl+C.

Data is kept outside the project, in `~/.local/share/personalfinapp`. Set `FINAPP_DATA_DIR` to
an absolute path to use another directory. `npm run sample-data` writes to the `sample` folder
inside it; each run replaces the sample accounts, liabilities, labels, rules and transaction
months, and clears suggestions waiting for approval.

### Label your spending

Change any transaction's category in the dashboard; your choice always wins. Suggested rules
("always label this merchant as shopping") wait above the transaction list until you
approve or reject them, and an approved rule can be removed. The dashboard also shows spending
by category for each month.

### Ask an agent about your finances

The app has an MCP server with seven tools. Four only read: account balances, transactions,
monthly cash flow, and where money comes from and goes. Two change things, and one looks up
merchants:

- `label_transactions` sets categories. They apply at once, but never replace your own choice
  or an approved rule.
- `propose_merchant_rule` suggests a rule for a merchant. It does nothing until you approve it
  in the dashboard.
- `lookup_merchant` finds out which business a merchant is. It is off until you set it up
  (below).

To categorize, the agent is told to look up each merchant first and, if it is still unclear
what a transaction was for, to ask you in the conversation instead of guessing.

It serves the sample set only. To connect Claude
Code, replace `<project>` with this folder's full path:

```sh
claude mcp add personalfinapp -- node <project>/packages/mcp/src/main.ts
```

Start the server with `node` as shown, not through `npm run`, which writes its own lines to
stdout and breaks the protocol. The app must be running (`npm start`) when the agent asks for
data; if it isn't, the tools say so. If you set `FINAPP_DATA_DIR`, set the same value for both
the app and the MCP server (for Claude Code, add `--env FINAPP_DATA_DIR=/your/directory` before
the `--`).

#### Merchant lookup (optional)

Set `FINAPP_LOOKUP_URL` to the search address of a service that answers in
[SearXNG's JSON format](https://docs.searxng.org/dev/search_api.html), then start the app, for
example a SearXNG you run on this computer with its `json` format turned on:

```sh
FINAPP_LOOKUP_URL=http://127.0.0.1:8888/search npm start
```

The address must use `https`, or `http` only for this computer. Services that need a key or use
another format aren't supported yet.

For each lookup the app sends the merchant's name, and only one that is in your transactions:
never your transactions' amounts, dates, accounts or descriptions. Some bank names carry such
details inside them, so before sending, the app also removes email addresses, amounts with a
currency sign or decimals, dates, and numbers of three digits or more (or more than three digits
in all). Short numbers that look like part of a name still go, as in `Forever 21` or `Card 12`,
and so do numbers written as words and people's names, such as in payments to people. The search service (and, for SearXNG, the engines it asks) sees what is sent. Without
the setting nothing is sent, and the agent asks you about merchants it isn't sure of.

If a lookup fails, the agent says so, and the terminal where you ran `npm start` shows why,
for example `HTTP 403` when SearXNG's `json` format is not turned on.

Whatever the tools return is sent to your AI provider. An agent you start in a terminal also has
whatever access you give it, including to the data files themselves.

| Package | Purpose |
|---|---|
| `packages/shared` | Constants, data schemas, money formatting, cash flow math and reports |
| `packages/server` | Local server that serves the dashboard and the agent's requests, and writes the data |
| `packages/mcp` | MCP server with the agent's tools; calls the local server |
| `packages/web` | React dashboard |
