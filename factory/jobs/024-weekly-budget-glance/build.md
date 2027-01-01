# 024 build

## Summary
- `packages/shared/src/weekly-budget.ts` (new, exported as `./weekly-budget`): `weekDates`, `weeklyBudget`. `spending-limit.ts` only gained `export` on `monthBounds`, `savingsData`, `limitItems`.
- `reports.ts`: `weeklyBudgetReport`. `overview.ts` (shared): `Overview.weeklyBudget`.
- `server/overview.ts` (`readOverview(dir, today)`), `server/agent-api.ts` (`readAgentReport(..., today)`, `week` in `spending-limit`), `mcp/server.ts` (description), `web/App.tsx` (renders the section first on Home). These one-line wirings, signatures and doc comments are Claude's, not Qwen's.
- `web/src/GlanceSection.tsx` (new). README ("Pages", "Spending limit") and `docs/architecture.md`.
- Existing tests changed only for the new `weeklyBudget` key, the "At a glance" heading and the `week` part (fixtures in web and server tests).

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| week-dates | shared/src/weekly-budget.ts | qwen | no |
| weekly-budget | shared/src/weekly-budget.ts | qwen | no |
| weekly-budget-report | shared/src/reports.ts | qwen | yes (what the agent sees) |
| glance-table | web/src/GlanceSection.tsx | qwen | no |
| glance-section | web/src/GlanceSection.tsx | qwen | no |

## Acceptance criteria
| AC | met | shown by |
|---|---|---|
| AC1 | yes | `npm test` passes; no dependency added; `bundle.test.ts` passes (GlanceSection imports only a type from weekly-budget) |
| AC2-AC8 | yes | `shared/src/weekly-budget.test.ts` |
| AC9 | yes | `server/src/weekly-budget-http.test.ts`; email expense case at the end of `receipts.test.ts` |
| AC10 | yes | `weekly-budget-http.test.ts`, `spending-limit-http.test.ts` (empty data), `mcp/src/spending-limit.test.ts` (week, description, 25 tools) |
| AC11 | yes | `web/src/glance.test.tsx`, `pages-app.test.tsx` |
| AC12 | yes | Headless Firefox, built app with sample data, 320px viewport, Home: scrollWidth 320, glance table 286 of 286; screenshot looked right |
| AC13 | yes | README and docs/architecture.md diff |

## Tests
`npm test` (type check and vitest): 143 files, 3640 tests passed. There is no lint script in package.json, so no linter was run.

## Review responses
### Round 1 (code, security and UX passed; UI asked for one change)
- **Required (UI): no gap above the glance table.** Fixed with a scoped rule in `styles.css`; the test in `glance.test.tsx` failed before the fix and passes after. Rechecked at 320px in headless Firefox: gap visible, no sideways scroll. Config and styles only, so no Qwen patch.
- Suggestions taken: the same rule spaces stacked paragraphs (UI); README now says "Unlike the spending limit" (UX).
- Suggestions not taken: bold "Left this week" row (UI); a note explaining the two weekly figures (UX, the spec fixes the section's sentences); dropping `noNegZero` and re-wrapping the `App.tsx` comment (code).

## Qwen
3 of 5 passed first try, 2 were patched once each, 0 fell back to Claude.
- The first `implement` for weekly-budget.ts hit a llama server HTTP 500 (unparsable tool call) after writing `week-dates`; a second brief (`weekly-budget-2.md`) wrote `weekly-budget`.
- `weekly-budget` patch: it subtracted spending before the month's first day instead of before `firstDate`, plus a type error.
- `glance-section` patch: type errors only.
