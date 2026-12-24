# 012 build

## Summary
The spending limit now covers the calendar month of the newest transaction.
- `packages/shared/src/spending-limit.ts`: `month` replaces `payer`, `periodStart`, `nextPayday`; `daysLeft` counts `asOf`; `mainIncome` removed, `monthBounds` added; new assumption texts.
- `packages/shared/src/reports.ts`: report type and `spendingLimitReport` follow.
- `packages/web/src/SpendingLimitSection.tsx`: new "left to spend" line and month texts.
- `packages/mcp/src/server.ts` (tool description), `overview.ts` (comment), README.md, `docs/architecture.md`.
- The six spending limit test files (calculation, report, sample, HTTP, MCP, dashboard) were updated as the period required. The job 011 tests for choosing the main income (ties) were removed with `mainIncome`.

`forecast.ts`, routes and dependencies are unchanged. FACTORY markers are left in.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| month-bounds | packages/shared/src/spending-limit.ts | qwen | no |
| limit-items | packages/shared/src/spending-limit.ts | qwen | yes (bank text, outside data) |
| later-bills | packages/shared/src/spending-limit.ts | qwen | no |
| limit-assumptions | packages/shared/src/spending-limit.ts | qwen | no |
| spending-limit | packages/shared/src/spending-limit.ts | qwen | yes (outside data) |
| limit-report | packages/shared/src/reports.ts | qwen | yes (bank text must stay inside untrusted) |
| limit-summary | packages/web/src/SpendingLimitSection.tsx | qwen | no |
| limit-items-table | packages/web/src/SpendingLimitSection.tsx | qwen | yes (renders bank text) |

## Acceptance criteria
| AC | met | shown by |
|---|---|---|
| AC1 | yes | `npm test` exits 0; grep of `packages/` finds no `nextPayday` or spending limit `payer` |
| AC2 | yes | spending-limit.test.ts "works out the month's limit" |
| AC3 | yes | spending-limit.test.ts "rounds down, with asOf ..." (four rows) |
| AC4 | yes | spending-limit.test.ts: last day/next 1st, 1st/previous month, 31-day month, December, leap February, two incomes, shortfall and exactly zero; `limitOf` checks item sums |
| AC5 | yes | spending-limit.test.ts: actual/usual, loan, card and gifts, savings block, sorting, unsafe ids, unchanged inputs |
| AC6 | yes | spending-limit.test.ts "assumptions" block |
| AC7 | yes | server/src/spending-limit-sample.test.ts |
| AC8 | yes | spending-limit-report.test.ts, spending-limit-http.test.ts, mcp/src/spending-limit.test.ts |
| AC9 | yes | web/src/spending-limit.test.tsx |
| AC10 | yes | README.md "Spending limit" and tool list; docs/architecture.md "Spending limit" and open question (read, no test) |

## Tests
`npm test` (type check, then vitest): 81 files passed, 1864 tests passed. There is no linter script in package.json, so none was run.

## Review responses
### Round 1
- **Required (code review): missing `key` warning in `LimitSummary`.** Fixed. Added the test "renders without React warnings" (failed first), then Qwen patched `limit-summary` back to a fragment with conditionals. The security, UI and UX reviews suggested the same.
- **Suggestions not taken:** restoring the `addItemEntries` helper in `limitItems`, removing `noNegZero`, restoring the early return in `spendingLimitReport` (style only, behavior is correct), and weighting one of the two `total` lines differently (the spec gives both `className="total"`).

## Qwen
6 of 8 functions passed first time; 2 were patched once before review (`limit-items`: every item got every recurring transaction; `spending-limit`: one strict-null type error); none fell back to Claude. `limit-summary` was patched once more for review round 1.
The first call on `spending-limit.ts` ran out of model context after writing three of five functions, so the other two were sent in a second brief (`tasks/spending-limit-2.md`).
