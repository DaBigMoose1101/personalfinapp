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
months.

| Package | Purpose |
|---|---|
| `packages/shared` | Constants, data schemas, money formatting and cash flow math |
| `packages/server` | Local server that serves the dashboard and its read-only data |
| `packages/mcp` | Placeholder for the MCP server |
| `packages/web` | React dashboard |
