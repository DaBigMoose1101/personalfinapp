# 004: build

## Summary
- `packages/shared`: new `bank-text.ts`, `data-dir.ts` (moved from the server), `agent-session.ts`,
  `agent-inputs.ts`, `reports.ts`; `flowOf` in `cash-flow.ts`, used by `monthlyCashFlow`; exports.
- `packages/server`: new `agent-api.ts`; `readDataSet` in `overview.ts`; `agentToken` and `/api/agent/` in
  `server.ts`; agent token and `agent-session.json` in `main.ts`; `config.ts` re-exports `resolveDataDir`.
- `packages/mcp`: `app-client.ts`, `server.ts`, `main.ts`; the placeholder `index.ts` is removed. New
  dependencies: `@modelcontextprotocol/sdk` ^1.32.3 and `zod`.
- `README.md` and `docs/architecture.md`.

Choices the spec left open (please check):
- Money flow order "cents descending, then name ascending, null last": null sorts last among equal amounts, not
  after every group.
- `share` is never "-0.0%".
- `fetchReport` adds one rule to the spec's table: a 400 or 500 reply that contains the token gives "unexpected
  answer" instead of being passed on.
- `fetchReport` with a redirect: not followed. It reports "isn't running" (fetch rejects, like a failed
  connection). The table could also be read as "unexpected answer"; the test accepts either.
- A 200 reply that is not JSON is "unexpected answer".
- With an empty (but set) `agentToken`, every `/api/agent/` request gets 401.

## Functions
All owned by Qwen. S = security-sensitive.

| id | file | S |
|---|---|---|
| flow-of, monthly-cash-flow | shared/src/cash-flow.ts | |
| clean-bank-text | shared/src/bank-text.ts | S |
| label-of, clean-merchant, format-totals, accounts-report, matches-search, transactions-report, cash-flow-report, build-side, money-flow-report | shared/src/reports.ts | S (masking) |
| read-data-set, read-overview | server/src/overview.ts | S |
| parse-query, read-agent-report | server/src/agent-api.ts | S |
| respond-to-api, handle-request | server/src/server.ts | S |
| remove-agent-session, main | server/src/main.ts | S |
| fetch-report | mcp/src/app-client.ts | S |
| run-report, create-mcp-server | mcp/src/server.ts | S |
| mcp-main | mcp/src/main.ts | S |

`monthly-cash-flow`, `read-overview`, `respond-to-api`, `handle-request` and `main` (server) already existed and
were re-stubbed. Schemas in `agent-inputs.ts` and `agent-session.ts` are declarations written by Claude, as is
the moved `resolveDataDir` (unchanged text).

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm ci && npm test` exits 0; the only existing test file changed is `server/src/main.test.ts` |
| 2 | yes | `shared/src/flow-of.test.ts`; `cash-flow.test.ts` unchanged and passing |
| 3 | yes | `shared/src/bank-text.test.ts` |
| 4 | yes | `shared/src/reports.test.ts` |
| 5 | yes | `server/src/reports-sample.test.ts` |
| 6 | yes | `shared/src/agent-inputs.test.ts` |
| 7 | yes | `server/src/agent-http.test.ts`, `agent-api.test.ts` |
| 8 | yes | `server/src/main.test.ts` |
| 9 | yes | `mcp/src/app-client.test.ts` |
| 10 | yes | `mcp/src/server.test.ts` |
| 11 | yes | `mcp/src/main.test.ts` |
| 12 | yes | `mcp/src/server.test.ts`, "hostile bank text" |
| 13 | yes | `mcp/src/main.test.ts`, "packages/mcp"; `web/src/bundle.test.ts` |
| 14 | yes | README.md, docs/architecture.md; tests use temporary directories; `git status` clean |

Not checked: connecting a real Claude Code session (`claude mcp add`). The stdio process and SDK client tests
stand in for it.

## Tests
`npm ci && npm test`: exit 0; type check clean; 34 test files, 700 tests passed (690 before round 1). The repository has no linter.

Before implementing, the new tests failed against the stubs except `agent-inputs.test.ts` (it tests schema
declarations, which have no stub) and the import boundary check in `mcp/src/main.test.ts`.

Builder fixes to its own work: a marker id used twice (`main` in the MCP package is now `mcp-main`); a length
error in one `cleanBankText` test (it expected 121 characters to be kept); one `readDataSet` test relied on
`writeTransactions` keeping input order, which it sorts.

## Review responses
### Round 1 (code CHANGES, security PASS, UI PASS, UX CHANGES)
| Required change | Done |
|---|---|
| Code 1: `cleanBankText` returned the raw text if a step failed | Failing test, then the `try`/`catch` removed (Qwen, `bank-text.round-1.md`). Such input now throws, so the server answers 500 "Internal error". The doc comment no longer says "Never throws". |
| Code 2: `share: "-0.0%"` | Failing test, then fixed (Qwen, `reports.round-1.md`). |
| Code 3: `?__proto__=x` answered 200 | Failing tests, then `parseQuery` rejects that key and builds with `Object.fromEntries` (Qwen, `agent-api.round-1.md`). |
| Code 4: unknown name with a repeated key answered 400 | Failing test, then the name is checked first (same patch). |
| Code 5: unused `share` in `buildSide` | Deleted (with code 2). |
| UX 1: "Negative is money out" was false for much of the output | Tool descriptions rewritten per tool (mine; they are constants), with a test. "Negative is money out" is now said of a transaction's `amount`; the summaries say `out` is positive spending, negative only when refunds exceed it; accounts say what a negative balance and `owed` mean. |

Security suggestions 1 and 2 are covered by code 3 and 1. The other suggestions are non-blocking and were not
done. Worth the user's attention:
- UX: `claude mcp add` defaults to local scope, so only agents started from that folder see the tools, while the
  spec expects any terminal to work. The README gives the spec's command without `--scope user`.
- Code and security: SIGHUP (closing the terminal) leaves `agent-session.json` behind.
- Security: restrict the format of `id` and `accountId` before the Plaid job serves real data.

## Qwen
24 functions: 19 passed first try, 5 were patched (one patch each), 0 fell back to Claude. Round 1 patched four
more times (clean-bank-text, build-side, parse-query, read-agent-report), each passing on the first patch.
Patched: flow-of (checked transfer labels after the sign), monthly-cash-flow (strict index type error),
cash-flow-report (type narrowing lost in a callback), respond-to-api (served agent paths to the dashboard token
when there was no agent token), fetch-report (used a type it had not imported).
