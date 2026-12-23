# 001: Project skeleton

## Goal

After `npm ci`, the user runs `npm start`, opens the printed local address, and sees an empty
dashboard. Later jobs get the four workspaces, one start command and one test command to build on.

## Scope

**In:** npm workspaces `shared`, `server`, `mcp`, `web`; strict TypeScript; test setup; a
static-file server bound to 127.0.0.1 with Host and Origin checks; an empty React page; a
`Development` section in README.md.

**Out:** API routes, data directory and schemas, Plaid, `.env` loading, MCP tools or SDK, chat,
`agent/`, charts, page routing, opening a browser automatically, hot-reload dev mode, linter,
formatter, CI. The per-launch token is also out (see Assumptions).

## Approach

**Stack** (language, React and Vite are set by `docs/architecture.md`): npm workspaces, because npm
ships with Node; Node's own `http` module and built-in TypeScript type stripping, so the server needs
no framework or build step; Vitest, because it shares Vite's setup.

**Root files**
- `package.json`: private, `"type": "module"`, workspaces `packages/*`, engines `node >=22.18`. Scripts:
  - `build`: Vite build of `packages/web` into `packages/web/dist`
  - `start`: `build`, then `node packages/server/src/main.ts`
  - `typecheck`: `tsc --noEmit`
  - `test`: `typecheck`, then `vitest run`
- `package-lock.json`, committed.
- `tsconfig.json`: one for all packages. `strict`, `noUncheckedIndexedAccess`, `noEmit`,
  `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `module: "preserve"`,
  `moduleResolution: "bundler"`, `jsx: "react-jsx"`. TypeScript 5.9.x, like `factory/bin`.
- `vitest.config.ts`: include only `packages/**/*.test.{ts,tsx}`, so `.worktrees/` and `factory/`
  are never picked up. Web tests use jsdom and React Testing Library.
- `.gitignore`: add `dist/` and `.env`.

Packages are named `@finapp/<folder>`, private, ESM. Relative imports include the `.ts`/`.tsx`
extension. Tests sit beside the code.

**`packages/shared/src/index.ts`** (its package `exports` points here; no build). Constants only:
`APP_NAME = "Personal Finance"`, `SERVER_HOST = "127.0.0.1"`, `DEFAULT_PORT = 4827`.

**`packages/mcp/src/index.ts`**: placeholder exporting `MCP_SERVER_NAME = "personalfinapp"`. No
functions and nothing to run yet.

**`packages/server/src/`**

`config.ts`
- `parsePort(value: string | undefined): number`. `undefined` or `""` returns `DEFAULT_PORT`.
  Otherwise the value must be only ASCII digits and between 1024 and 65535. Anything else (`"80"`,
  `"4827x"`, `" 4827"`, `"-1"`, `"1e4"`) throws `RangeError` with the message
  `FINAPP_PORT must be a whole number from 1024 to 65535`.

`guard.ts`
- `isAllowedHost(host: string | undefined, port: number): boolean`. True only for
  `127.0.0.1:<port>` or `localhost:<port>`, ignoring case. Missing, no port, wrong port, or
  lookalikes such as `localhost:4827.evil.com` are false.
- `isAllowedOrigin(origin: string | undefined, port: number): boolean`. `undefined` is true, since
  ordinary navigation sends no Origin. Otherwise true only for exactly `http://127.0.0.1:<port>` or
  `http://localhost:<port>`. `"null"`, `""` and `https:` are false.

`static.ts`
- `resolveStaticPath(root: string, urlPath: string): string | null`. Pure; no disk access. `urlPath`
  has no query string. Percent-decode once, then map `/` to `<root>/index.html` and other paths to a
  file under `root`. Return null if decoding fails, the path doesn't start with `/`, it contains NUL
  or a backslash, any segment starts with `.`, or the result is outside `root`.
- `contentTypeFor(filePath: string): string`. By extension, ignoring case: `.html`, `.css`, `.js`
  as `text/html`, `text/css`, `text/javascript`, each with `; charset=utf-8`; `.svg` as
  `image/svg+xml`; `.png` as `image/png`; `.ico` as `image/x-icon`; `.woff2` as `font/woff2`;
  otherwise `application/octet-stream`.

`server.ts`
- `handleRequest(req: IncomingMessage, res: ServerResponse, options: { port: number; webRoot: string }): Promise<void>`.
  Checks run in this order:
  1. Host or Origin not allowed: 403 `Forbidden`.
  2. Method other than GET or HEAD: 405 `Method not allowed`, with `Allow: GET, HEAD`.
  3. Drop everything from the first `?` in `req.url`, then resolve. Null, missing file or directory:
     404 `Not found`. Any other read error: 500 `Internal error`.
  4. Otherwise 200 with the file and its content type.

  Error bodies are exactly those words as `text/plain; charset=utf-8`; they never include the path or
  error details. HEAD sends the same status and headers with no body. Every response from this function carries
  `Content-Security-Policy: default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Cache-Control: no-cache`.
  No CORS headers are ever sent. Never rejects.
- `startServer(options: { port: number; webRoot: string }): Promise<RunningServer>`, where
  `RunningServer = { host: string; port: number; url: string; close(): Promise<void> }`. Always binds
  `SERVER_HOST`; the host is not configurable. Port 0 picks a free port (for tests), and the actual
  port is used for the Host and Origin checks. `host` and `port` come from the listening socket;
  `url` is `http://127.0.0.1:<port>`. `close()` also ends open connections. Rejects with an `Error`:
  - `webRoot/index.html` missing: `The dashboard is not built. Run "npm start" from the project folder.`
  - port in use: `Port <port> is already in use. Close the other program or set FINAPP_PORT.`
  - other listen errors: passed through unchanged.

`main.ts`
- `main(): Promise<void>`. Reads `FINAPP_PORT`, finds `packages/web/dist` relative to its own file (not
  the working directory), starts the server, and prints `Personal Finance is running at <url>`. On
  failure, prints only the error's message to stderr and sets exit code 1. SIGINT or SIGTERM closes
  the server and exits 0.

**`packages/web/`**: `index.html` (`lang="en"`, title `Personal Finance`, viewport tag), Vite config
with the React plugin, `src/main.tsx`, `src/App.tsx`, `src/styles.css`.
- `App()` takes no props and makes no requests. It renders a `<header>` with `APP_NAME` as the only
  `h1`, and a `<main>` with the `h2` `No accounts yet` and the text
  `Your accounts, transactions and charts will appear here.` No buttons or links that do nothing.
- Plain CSS, system fonts, light and dark through `prefers-color-scheme`, WCAG AA text contrast,
  usable at 360 px wide. No inline styles or scripts and no outside resources, since the CSP blocks them.

**README.md**: keep the existing text and add `## Development` with the stack, Node version,
`npm ci`, run command, `FINAPP_PORT`, test command, and what each package is for.

## Acceptance criteria

- **AC1** In a clean checkout, `npm ci && npm test` exits 0.
- **AC2** `npm ls --workspaces --depth=0` lists `@finapp/shared`, `server`, `mcp` and `web`; `server`,
  `mcp` and `web` each import from `@finapp/shared`.
- **AC3** `npm start` builds the dashboard and prints its address. `curl -i http://127.0.0.1:4827/`
  returns 200 HTML, and the script and stylesheet it references also return 200.
- **AC4** The server listens only on 127.0.0.1: `RunningServer.host` is `127.0.0.1`, and
  `ss -ltn` shows no other address for the port.
- **AC5** Requests with a wrong Host or a foreign or `null` Origin get 403; both allowed hosts get 200.
- **AC6** Raw requests for `/../package.json`, `/%2e%2e/package.json`, `/..%2fpackage.json`,
  `/%00`, `/%zz` and `/.env` get 404 and reveal no file contents or paths. Tests must use
  `node:http` or a socket, because `fetch` normalizes paths and controls the Host header.
- **AC7** POST gets 405 with `Allow: GET, HEAD`; HEAD `/` gets 200 with no body; an unknown path gets 404.
- **AC8** 200, 403, 404 and 405 responses all carry the four listed headers and no
  `Access-Control-Allow-Origin`.
- **AC9** `parsePort`, `resolveStaticPath`, `contentTypeFor` and the guards pass tests for every case above.
- **AC10** An invalid `FINAPP_PORT`, a port in use, or a missing build prints the stated message
  without a stack trace and exits 1. SIGTERM to the server process exits 0.
- **AC11** `App` renders one `h1`, `Personal Finance`, and the empty state text above.
- **AC12** README.md has the `Development` section, and `git status` is clean after a build and test run.

## Test command

`npm test`

## Assumptions

- **Token deferred.** The architecture requires a per-launch token. This server exposes only the public
  dashboard files, with no data or actions, so there is nothing for it to protect yet. The first job
  that adds an API route must add the token. Host and Origin checks are included now.
- "One start command" means build, then serve from one process. A hot-reload mode can come later.
- `mcp` is a placeholder because the MCP server is its own backlog item. `npm start` doesn't launch it;
  agents start it over stdio.
- Port 4827 is an arbitrary fixed default, so the address stays the same between launches.
- Ports below 1024 are rejected: they need extra privileges, and port 80 is left out of Host headers.
- "Personal Finance" is a working display name; the project has no product name yet.
- Unknown paths return 404 rather than the dashboard, since there is no page routing.
- Type checking is part of `npm test`. No linter or formatter was requested, so none is added.
- Node 22.18 is the minimum because it runs TypeScript files without a flag. The Node headers
  installed on this computer are 22.23; the builder should confirm with `node --version`.
