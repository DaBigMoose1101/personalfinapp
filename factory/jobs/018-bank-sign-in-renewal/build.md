# 018 build

## Summary
- Plaid client: `createSignInLink` (update mode) and `needsSignIn` (`/item/get`).
- `banks.ts`: detection in `syncOne` (mark kept in memory), `signIn`, its waiting loop.
- Routes: `POST /api/banks/sign-in`, `GET /api/agent/bank-connections`, `POST /api/agent/bank-sign-in`. The two agent routes are in `AGENT_BANK_ROUTES` (bank-api.ts), answered by their own handler in server.ts.
- MCP: `get_bank_connections`, `request_bank_sign_in` (22 tools). Dashboard: status, button, named link block, reload on a new revision.
- Docs: README, docs/architecture.md, agent/AGENTS.md.
- `bankErrorMessage`'s new text is a one-string change I made directly.
- Besides the changes AC1 lists, existing tests needed: `signIn` on the hand-made `Banks`, an `/item/get` reply in the fake Plaid of banks-http.test.ts, arguments for the new tool in server.test.ts's "app is stopped" case, and the distinct-phrase count in chat.test.tsx.

## Plaid check
Checked against plaid.com/docs (update mode, Hosted Link, API items and link): Hosted Link supports update mode; update mode takes `access_token` and no products; the access token doesn't change; `/item/get` returns `item.error` as a nullable object with `error_code`. The docs match the spec. They don't say whether a finished update-mode session has `item_add_results` in `/link/token/get`; `done` and `ended` are treated alike, so either works. In sandbox, update-mode Hosted Link sessions expire after 30 minutes, the app's own limit.

**A renewal was not tried against the real Plaid sandbox** (needs the user's keys). To try: `/sandbox/item/reset_login`, then Sync, then "Sign in again".

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| create-sign-in-link | packages/server/src/plaid-client.ts | qwen | yes: access token, link URL |
| needs-sign-in | packages/server/src/plaid-client.ts | qwen | yes: access token |
| bank-state | packages/server/src/banks.ts | qwen | yes: what leaves the server |
| bank-cancel | packages/server/src/banks.ts | qwen | no |
| end-connect | packages/server/src/banks.ts | qwen | no |
| sync-one | packages/server/src/banks.ts | qwen | yes: tokens, detection |
| bank-sign-in | packages/server/src/banks.ts | qwen | yes: who may get a link |
| watch-sign-in | packages/server/src/banks.ts | qwen | yes: never exchanges or writes tokens |
| finish-sign-in | packages/server/src/banks.ts | qwen | no |
| apply-bank-request | packages/server/src/bank-api.ts | qwen | yes: outside input |
| bank-connections-report | packages/server/src/bank-api.ts | qwen | yes: agent output |
| apply-agent-sign-in | packages/server/src/bank-api.ts | qwen | yes: outside input, link to agent |
| respond-to-agent-banks | packages/server/src/server.ts | qwen | yes: token and method checks |
| register-bank-tools | packages/mcp/src/server.ts | qwen | yes: agent surface |
| request-banks | packages/web/src/banks.ts | qwen | yes: dashboard token |
| use-revision-reload | packages/web/src/banks.ts | qwen | no |
| banks-send | packages/web/src/banks.ts | qwen | no |
| reload-unless-posting | packages/web/src/banks.ts | qwen | no |
| banks-sign-in | packages/web/src/banks.ts | qwen | no |
| bank-row | packages/web/src/BanksSection.tsx | qwen | yes: bank names rendered |
| banks-section | packages/web/src/BanksSection.tsx | qwen | yes: link and names rendered |

## Acceptance criteria
| AC | status | shown by |
|---|---|---|
| AC1 | met | `npm test` exits 0; no dependency added. Existing tests changed for the new fields, message, tool count, reload on a new revision, and the items listed under Summary |
| AC2 | met | plaid-client.test.ts: createSignInLink, needsSignIn |
| AC3 | met | banks.test.ts: "detecting a bank that needs a new sign-in" |
| AC4 | met | banks.test.ts: "signIn" |
| AC5 | met | banks.test.ts: "signIn" refusals, same link while waiting, 409 while the link is made |
| AC6 | met | banks-http.test.ts, banks-agent-http.test.ts |
| AC7 | met | banks-agent-http.test.ts "keeps keys and tokens out of every reply and file"; mcp bank-tools.test.ts |
| AC8 | met | mcp bank-tools.test.ts, server.test.ts; agent-restrictions.test.ts (expects AGENT_TOOL_NAMES, now 22) |
| AC9 | met | web banks.test.tsx: "signing in again", "a new revision" |
| AC10 | met | banks-agent-http.test.ts: revision raised on success, not on refusals |
| AC11 | met | SECURITY_HEADERS unchanged; bundle.test.ts passes; new tests use temporary directories and fake Plaid |
| AC12 | met | README.md, docs/architecture.md, agent/AGENTS.md (no automated test; read the diff) |

## Tests
`npm test` (type check, then vitest): 115 files, 2587 tests passed. `npm run build` also succeeds. The repo has no linter.

Test mistakes of mine, found after implementation and fixed (no Qwen code changed for them): a race in the "409 while the link is made" case (the fake link resolved too early), plus the three existing-test updates in the last Summary line other than `signIn`. I also added a missing `BankState` type import to bank-api.ts (skeleton error).

## Review responses
### Round 1
Code, security and UX reviews passed with no required changes; the UI review asked for one.
- **UI 1 (required), long bank name widens the link block:** done. `.bank-link p` in styles.css has `min-width: 0; overflow-wrap: anywhere;`. A test in banks.test.tsx checks the rule (failed before the fix). The page was not rendered in a browser.
- **Code suggestions 1 and 2 (rewrap the `useBanks` doc comment and add sign-in to it; rewrap the README paragraph):** done.
- **Code 3 and UX 3 (wording when the sync after Plaid's page fails for another reason):** not changed; the spec asks for this message.
- **UX 1 and 2 (announce or focus the new link; return focus to "Sign in again" after Cancel):** not changed; the spec keeps the link block and Cancel as they are. Worth a later job.

## Qwen
21 functions: 21 passed first try, 0 patched, 0 fell back to Claude.
