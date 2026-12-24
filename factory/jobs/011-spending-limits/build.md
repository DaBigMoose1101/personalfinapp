# 011: build

## Summary
- New `packages/shared/src/spending-limit.ts` (exported as `./spending-limit`): the calculation.
  `forecast.ts` now exports `detectItems` and `otherSpending`, otherwise unchanged.
- `Overview.spendingLimit`; `spendingLimitReport`; `spendingLimitInput`; `GET /api/agent/spending-limit`;
  `get_spending_limit` (fifteen tools) in agent-tools and the MCP server.
- New `packages/web/src/SpendingLimitSection.tsx` between Accounts and Money in and out; chat phrase.
- README "Spending limit" part and tool counts; `docs/architecture.md`.
- One-line wiring inside existing functions (agent-api branch, tool registration, overview field,
  App placement) was written by Claude as skeleton, not by Qwen.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| main-income | shared/src/spending-limit.ts | qwen | no |
| savings-data | shared/src/spending-limit.ts | qwen | yes (label lookup by transaction id) |
| limit-items | shared/src/spending-limit.ts | qwen | no |
| later-bills | shared/src/spending-limit.ts | qwen | no |
| limit-assumptions | shared/src/spending-limit.ts | qwen | no |
| spending-limit | shared/src/spending-limit.ts | qwen | no (money formula) |
| limit-report | shared/src/reports.ts | qwen | yes (what the agent sees; bank text) |
| limit-summary | web/src/SpendingLimitSection.tsx | qwen, 1 patch | yes (renders bank text) |
| limit-numbers | web/src/SpendingLimitSection.tsx | qwen | no |
| limit-counted | web/src/SpendingLimitSection.tsx | qwen | yes (renders bank text) |
| limit-section | web/src/SpendingLimitSection.tsx | qwen | no |

## Acceptance criteria
All met by `npm test`. Test files are under `packages/`.
- AC1: met. `npm test` exits 0. Existing tests changed for the tool count, the new overview field
  (web fixtures; `api.test.ts`, `main.test.ts`, `overview.test.ts`) and the new heading
  (`App.test.tsx`, `changes.test.tsx`).
- AC2, AC3, AC4, AC5: met. `shared/src/spending-limit.test.ts` (hand-computed).
- AC6: met. `server/src/spending-limit-sample.test.ts`.
- AC7: met. `server/src/spending-limit-http.test.ts`.
- AC8: met. `mcp/src/spending-limit.test.ts`, `mcp/src/server.test.ts`, `server/src/agent-restrictions.test.ts`.
- AC9: met. `web/src/spending-limit.test.tsx`; relabeling in `server/src/spending-limit-http.test.ts`.
- AC10: met. "writes nothing" in the HTTP test; the existing bundle test passes.
- AC11: met. README.md and docs/architecture.md (no test; read the diff).

## Tests
`npm test` (type check and vitest): 81 files passed, 1864 tests passed. The project has no linter.
All 49 new tests failed against the stubs. Tests of the wiring listed above (tool list and count,
chat phrase count) were not run against a separate unwired state.

## Review responses
### Round 1
Code, security and UX passed; UI asked for one change.
- UI 1 (no gap under the numbers table): added `.table-scroll + p { margin-top: 0.5rem; }` to
  `web/src/styles.css`. A new test in `web/src/spending-limit.test.tsx` failed before the rule and
  passes now. It checks the stylesheet text, not a rendered page.
- Code suggestion 1: added a test that recurring savings interest counts as income, not savings.
  It passed at once; it guards the label filter.
- Not done (optional): the `Set` of ids in `limitItems` (code, security); the weight and `note` class
  suggestions (UI); the late-payday note, "Expected income" label and longer no-limit message (UX),
  which would change the spec's behaviour or wording.

## Qwen
11 functions: 10 passed first try, 1 patched once (`limit-summary`: a literal "$" before an already
formatted amount), 0 fell back to Claude. The first brief, with all six calculation functions,
overflowed the model's context and wrote nothing; it was split into two
(`tasks/spending-limit-1.md`, `-2.md`), which gave the context inline.
