# 019 build: Production Plaid

## Summary
Branch `factory/019-production-plaid`, committed, worktree clean.

- `FINAPP_DATA_SET=production` (new `plaid-environment.ts`, `app-banks.ts`; `config.ts`, `main.ts`, `overview.ts`), with its own address, secret name, items file and slots file.
- Slot recording, duplicate and failed-save removal through `/item/remove`, permission check on the items and slots files (`banks.ts`, `plaid-files.ts`, `plaid-client.ts`).
- Dashboard slot count, warning step and production texts (`App.tsx`, `BanksSection.tsx`, `styles.css`); new MCP notice.
- **Spec change (user's requirement):** `request_bank_sign_in` and `POST /api/agent/bank-sign-in` are removed, `get_bank_connections` lost the bank id, and `agent/AGENTS.md` has the no-access line. The build had been paused before any code was written, so nothing had to be redone.
- Docs: `README.md`, `docs/architecture.md`, new `docs/security-check.md` (no blocking items found).

Written by me rather than Qwen: the deletions for the removed tool (including the shortened `respondToAgentBanks`), and wiring: one line each in `main.ts`, `createPlaidClient` and `Dashboard` (two lines), constructor fields in `BankManager`, constants, types, schemas, tool descriptions and the notice. `createAppBanks` was removed from `main.ts`.

## Plaid documentation check
Read on plaid.com/docs (public pages only; `production.plaid.com` was never contacted).

- **Hosted Link in production:** the Hosted Link page says it can be tested in Production or Sandbox. No page says anything about Hosted Link and the Trial plan specifically; none excludes it.
- **Trial plan:** new teams in US/Canada (created on or after 2026-04-15), 10 Production Items; `/item/remove` does not give one back. Transactions and Liabilities are included.
- **When a slot is used:** billing says an Item "is deemed" created when the `public_token` is created (stated for fees), which matches the spec. The Trial section also says "All access tokens created in Production will count", and the duplicate-Items page says a duplicate is created "if an access token is requested" and advises not exchanging for one. So **the docs are ambiguous** on whether exchanging a duplicate (to remove it, as the spec requires) costs a slot that not exchanging would have saved. I followed the spec. Worth the approver's attention.
- **`/item/remove`:** POST with `access_token` (keys in headers; `reason_code` and `reason_note` optional, not sent); reply is `{ request_id }`.
- **my.plaid.com:** the docs say a user can revoke an Item's permission there (Plaid Portal). The page was reachable; revoking itself was not tried.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| parse-data-set | `packages/server/src/config.ts` | qwen | no |
| plaid-environment | `packages/server/src/plaid-environment.ts` | qwen | yes |
| read-plaid-keys | `packages/server/src/plaid-files.ts` | qwen | yes |
| check-private-file | `packages/server/src/plaid-files.ts` | qwen (1 patch) | yes |
| remove-item | `packages/server/src/plaid-client.ts` | qwen | yes |
| data-set-of | `packages/server/src/overview.ts` | qwen | no |
| bank-state | `packages/server/src/banks.ts` | qwen | yes |
| slot-use | `packages/server/src/banks.ts` | qwen | no |
| record-slot | `packages/server/src/banks.ts` | qwen (1 patch) | yes |
| remove-from-plaid | `packages/server/src/banks.ts` | qwen | yes |
| drop-duplicate | `packages/server/src/banks.ts` | qwen | yes |
| watch-link | `packages/server/src/banks.ts` | qwen | no |
| finish-link | `packages/server/src/banks.ts` | qwen | yes |
| create-banks | `packages/server/src/banks.ts` | qwen (1 patch) | yes |
| bank-connections-report | `packages/server/src/bank-api.ts` | qwen | yes |
| create-app-banks | `packages/server/src/app-banks.ts` | qwen | yes |
| uses-plaid | `packages/web/src/App.tsx` | qwen | no |
| empty-state-text | `packages/web/src/App.tsx` | qwen (1 patch) | no |
| data-note | `packages/web/src/App.tsx` | qwen | no |
| slot-count | `packages/web/src/BanksSection.tsx` | qwen | no |
| connect-confirm | `packages/web/src/BanksSection.tsx` | qwen | no |
| bank-link | `packages/web/src/BanksSection.tsx` | qwen | no |
| banks-section | `packages/web/src/BanksSection.tsx` | qwen | no |

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm test`; no change to any `package.json` |
| 2 | yes | `config.test.ts`; `main.test.ts` (default reads no Plaid file) |
| 3 | yes | `app-banks.test.ts` |
| 4 | yes | `app-banks.test.ts` (other set byte-identical), `sample-data.test.ts` |
| 5 | yes | `app-banks.test.ts` (730 days) |
| 6 | yes | `banks.test.ts` "connection slots" |
| 7 | yes | `banks.test.ts` "removing an Item that isn't kept" |
| 8 | yes | `banks.test.ts` "unusable secret files", `plaid-files.test.ts` |
| 9 | yes | `main.test.ts` (temporary HOME, fetch blocked) |
| 10 | yes | `app-banks.test.ts`, `agent-restrictions.test.ts` |
| 11 | yes | `web/src/banks.test.tsx` |
| 12 | yes | `mcp/src/server.test.ts` |
| 13 | yes | `docs/security-check.md`, `README.md`, `docs/architecture.md` (by reading; named test files checked to exist) |
| 14 | yes | `bank-tools.test.ts`, `agent-process.test.ts`; `grep` outside `factory/` finds the two names only in tests of their absence |
| 15 | yes | `bank-tools.test.ts` "no tool reaches the bank" (`remove_chart` is called with an unknown chart id, so it replies with an error) |
| 16 | yes | `banks-agent-http.test.ts` "the removed sign-in route" |
| 17 | yes | `banks-agent-http.test.ts` (end-to-end test, `expectOnlyFreshness`) |
| 18 | yes | existing sign-in tests in `banks.test.ts`, `web/src/banks.test.tsx` |

## Tests
`npm test` (type check, then vitest): **117 files, 2660 tests passed**, run after the round 1 changes. `npm run build` succeeds. `npm audit --omit=dev`: 0 vulnerabilities. The repo has no linter.

Test changes after the skeleton: one test of mine wrote a damaged items file with the default mode 0644, so the permission check fired first; it now writes it with 0600. Some new tests guard behavior that already held or removals done in the skeleton (absence tests, `sample-data`, agent restrictions), so they passed before the bodies were written.

## Notes for reviewers
- The BankState has `slots` set in production even while `setup` is set; the dashboard hides it then.
- Not tried: real Plaid (sandbox or production), and the dashboard in a browser.

## Review responses
### Round 1
Code, security and UI asked for changes; UX passed.

| Required change | From | Done |
|---|---|---|
| `recordSlot` counted a slot twice when the read worked and the write failed | code, security | Fixed by Qwen (`tasks/banks.ts.round-1.md`, 1 patch). Two new tests in `banks.test.ts` use a read-only config directory; both failed first (`used` was 2). My earlier tests only made the read fail |
| Warning block had no inner spacing | UI | Added the three suggested CSS rules in `styles.css`. No test; not viewed in a browser |

No suggestions were taken, since none was required. Ones the approver may want as follow-ups:
- "Sign in again" leaves the warning block's state set, so it reappears and takes focus after a renewal (code, UX).
- In production, a failed exchange or save doesn't say that a slot was used or to check `my.plaid.com` (UX, security). The spec keeps those messages as they are.
- A damaged items or slots file gives no next step; a user might delete it (UX).
- `createPlaidClient` still defaults `baseUrl` to the sandbox (security).

## Qwen
23 functions: 19 passed first try, 4 patched once (`check-private-file` rethrew its own error as "Couldn't read"; `create-banks` showed the generic message for a setup error; `empty-state-text` treated a missing data set as a Plaid one, partly because my doc comment did not say; `record-slot` counted a slot twice, found in review round 1), 0 fell back to Claude. `banks.ts` had to be split into four briefs: the first two calls filled Qwen's context without writing anything.
