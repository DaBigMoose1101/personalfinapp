# 003: build

## Summary
- `packages/shared`: `money.ts`, `cash-flow.ts`, `overview.ts` (types), and their three `exports` entries.
- `packages/server`: `overview.ts` (`readOverview`), `isAllowedToken` in `guard.ts`, the `/api` branch in
  `server.ts` (`respondToApi`), and the per-launch token and sample set in `main.ts`.
- `packages/web`: `session.ts`, `format.ts`, `search.ts`, `load.ts` (the fetch and its states), `App.tsx`,
  `AccountsSection.tsx`, `CashFlowSection.tsx`, `TransactionsSection.tsx`, `main.tsx`, `styles.css`.
- `README.md`: the `Development` section and package table.

Choices the spec left open:
- The token is kept in `sessionStorage`: per tab, so a new tab on the bare address shows the instructions.
- The count says "1 transaction" when the total is 1.
- Tables sit in focusable scroll containers so they can be scrolled by keyboard.
- AC13 is checked in a new `bundle.test.ts`, because AC1 allows no change to `build.test.ts`.

Builder fixes to its own skeleton: added the missing `Transaction` and `OverviewTransaction` type imports to
`server/src/overview.ts`. Added one test after the first run (a single match must read
"1 of 120 transactions"), which failed against Qwen's code and passes after its patch.

## Functions
All owned by Qwen. S = security-sensitive.

| id | file | S |
|---|---|---|
| format-cents | shared/src/money.ts | |
| list-months, monthly-cash-flow | shared/src/cash-flow.ts | |
| read-overview | server/src/overview.ts | S |
| is-allowed-token | server/src/guard.ts | S |
| respond-to-api, handle-request, start-server | server/src/server.ts | S |
| main | server/src/main.ts | S |
| take-token | web/src/session.ts | S |
| format-day, format-month, category-label, format-balance | web/src/format.ts | |
| search-transactions | web/src/search.ts | |
| load-overview | web/src/load.ts | S |
| accounts-section | web/src/AccountsSection.tsx | |
| cash-flow-section | web/src/CashFlowSection.tsx | |
| transaction-table, transactions-section | web/src/TransactionsSection.tsx | S (shows data file text) |
| dashboard, app | web/src/App.tsx | |
| render-app | web/src/main.tsx | S |

`handle-request` and `start-server` already existed; they were re-stubbed so Qwen could add `api`.

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm ci && npm test` exits 0; of existing tests only `App.test.tsx` and `main.test.ts` changed |
| 2 | yes | `shared/src/money.test.ts` |
| 3 | yes | `shared/src/cash-flow.test.ts` |
| 4 | yes | `server/src/overview.test.ts`, "cash flow of the sample data" |
| 5 | yes | `server/src/overview.test.ts` |
| 6 | yes | `server/src/api.test.ts`, `server/src/guard-token.test.ts` |
| 7 | yes | `server/src/api.test.ts`, "/api with unreadable data" |
| 8 | yes | `server/src/main.test.ts` |
| 9 | yes | `web/src/session.test.ts` |
| 10 | yes | `web/src/search.test.ts` |
| 11 | yes | `web/src/App.test.tsx`, "App states" |
| 12 | yes | `web/src/App.test.tsx`, "App loaded" |
| 13 | yes | `web/src/bundle.test.ts`, existing `build.test.ts` |
| 14 | yes | README.md; tests use temporary directories; `git status` clean |

Browser check: after round 1 the loaded page was rendered in headless Firefox at 1000px with sample data.
I did not check 320px or dark mode in a browser.

## Tests
`npm ci && npm test`: exit 0 (first build); type check clean; 23 test files, 484 tests passed (483 before round 1; `npm test` rerun after it). The repository has no linter.

## Review responses
### Round 1 (code PASS, security PASS, UX PASS, UI CHANGES)
| Required change | Done |
|---|---|
| UI: transaction dates wrap onto two or three lines | Added a failing test, then a `.date { white-space: nowrap; }` rule (mine) and `className="date"` on the date cell (Qwen patch, `TransactionsSection.round-1.md`). Also added the class to the stub's doc comment. Seen on one line at 1000px; 320px not re-rendered. |

This also covers UX suggestion 4. The other suggestions are non-blocking and were not done. Worth a later job:
- UI: a long description with no spaces stretches the table and pushes Account and Amount out of view.
- Code: `listMonths` does not pad years below 1000, so such a date (only a mistyped one) gives a 500.
- Code: transaction ids are unique only within a month file, but the table uses them as React keys; the sync
  job should keep them unique across months.
- Code: no test pins "current month" to local time rather than UTC.
- Security: `takeToken` stores before clearing the hash, so blocked session storage leaves the token in the address.
- UX: next steps in the error state, focus after "Show more" and "Try again", names for the scroll containers.
- UI and UX: month names wrap and figures start off screen at 320px.

## Qwen
23 functions: 15 passed first try, 8 were patched (one patch each, plus one round-1 patch to transaction-table), 0 fell back to Claude.
Patched: format-cents (printed "$-0.00" for -0), list-months, monthly-cash-flow, read-overview, take-token,
cash-flow-section (strict index type errors), transaction-table (`??` mixed with `||`; again in round 1),
transactions-section (singular word chosen by match count).
