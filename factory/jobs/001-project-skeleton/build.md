# 001: Project skeleton, build

## Summary

On `factory/001-project-skeleton` (two commits, FACTORY markers left in):
- Root: `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`
  (`dist/`, `.env`), README `Development` section.
- `packages/shared` (constants), `packages/mcp` (placeholder), `packages/server`
  (`config`, `guard`, `static`, `server`, `main`), `packages/web` (Vite config, `App`, CSS).

Choices beyond the spec's wording:
- `respond` is an internal helper in `server.ts` that sends every response with the security headers.
- `ENAMETOOLONG` and `ENOTDIR` count as "missing file" (404).
- `mcp` re-exports `APP_NAME` so that it imports from `@finapp/shared` (AC2).
- `jsdom` is 29.x: 31.x needs Node 22.22.2, above the spec's 22.18 minimum.

## Functions

| id | file | owner | security-sensitive |
|---|---|---|---|
| parse-port | packages/server/src/config.ts | qwen | yes (outside input) |
| is-allowed-host | packages/server/src/guard.ts | qwen | yes |
| is-allowed-origin | packages/server/src/guard.ts | qwen | yes |
| resolve-static-path | packages/server/src/static.ts | qwen, 1 patch | yes (path traversal) |
| content-type-for | packages/server/src/static.ts | qwen | low |
| respond | packages/server/src/server.ts | qwen | yes (security headers) |
| handle-request | packages/server/src/server.ts | qwen, 1 patch | yes |
| start-server | packages/server/src/server.ts | qwen, 1 patch | yes (bind address) |
| main | packages/server/src/main.ts | qwen, 1 patch | low (error output) |
| app | packages/web/src/App.tsx | qwen | no |

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| 1 | yes | fresh clone, `npm ci --prefer-offline && npm test`: exit 0 |
| 2 | yes | `npm ls --workspaces --depth=0` lists all four; `server`, `mcp`, `web` import `@finapp/shared` |
| 3 | yes | `npm start` in the clone, then curl: `/` 200 HTML, referenced `.js` and `.css` 200; `build.test.ts` |
| 4 | yes | `ss -ltnp` showed only `127.0.0.1:4827`; `server.test.ts` "listens on 127.0.0.1 only" |
| 5 | yes | `server.test.ts` "Host and Origin" |
| 6 | yes | `server.test.ts` "answers 404 to ... without revealing anything" (node:http) |
| 7 | yes | `server.test.ts` "methods" |
| 8 | yes | `server.test.ts` checks the headers on 200, 403, 404, 405, 500 |
| 9 | yes | `config.test.ts`, `static.test.ts`, `guard.test.ts` |
| 10 | yes | `main.test.ts`; also SIGTERM to the `npm start` server exited 0, `FINAPP_PORT=80` exited 1 |
| 11 | yes | `App.test.tsx` |
| 12 | yes | README section present; `git status --short` in the clone empty after test and build |

Not checked: the page was not viewed in a real browser, so layout at 360 px, dark mode and
contrast have not been checked visually.

## Tests

`npm test` (type check, then Vitest): 7 files, 173 tests passed, type check clean. All 173 failed
against the stubs. No linter is configured (out of scope in the spec), so none was run.

Changes to my own tests and stubs after the first commit:
- Removed `/index.html/` from the 404 list: `path.resolve` drops the trailing slash, so it serves
  `index.html`. The spec does not require a 404 there and nothing outside the root is reachable.
- Added "refuses a request with no Host header". Qwen's first `handleRequest` accepted such
  requests and no test caught it.
- The `App` stub got an explicit `ReactElement` return type, so the type check passes on stubs
  (before the first commit).

## Qwen

10 functions: 6 passed first try, 4 passed after one patch, 0 written by Claude.
