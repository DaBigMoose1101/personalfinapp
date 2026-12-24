# 009: Budget and goal proposals, build

## Summary

Branch `factory/009-proposals`: `d3ee98a` (skeleton and tests), then `c1e40fd` (implementation and docs), then the review round 1 commit.
FACTORY markers are still in. No new dependencies.

- **Shared:** `plans.ts` (new, in `exports`), `parseDollars`, plan and proposal schemas, tool inputs, three tool names,
  the four new `Overview` lists.
- **Server:** `plans.ts` (new), `storage.ts` (budget and goal files, `listProposals`, the two renames), `readPlans` in
  `overview.ts`, seven POST routes and `GET /api/agent/plans`, sample data clears both files.
- **MCP:** three tools and new `INSTRUCTIONS`.
- **Web:** `PlansSection.tsx` (new), wired into `App.tsx`; three chat phrases; `.plan-form` style.
- **Docs:** README, `docs/architecture.md`, `agent/AGENTS.md`.

Things for review and merge:
- The agent's token can now write two more kinds of suggestion (the spec's last assumption; may need approval at merge).
- The dashboard was not looked at in a real browser. Its checks are the jsdom tests and the bundle build test.
- To fit "Qwen writes every body", changes inside existing functions are small wiring calls to new stubs
  (`applyPlanChange`, `readPlans`, `clearPlans`, `registerPlanTools`). I wrote that wiring myself, plus the `plans`
  branch in `readAgentReport`, the schemas, the `writeProposal`/`deleteProposal` rename, and `invalidReply` in
  `change-api.ts` (the old local `invalid` moved to module level so both functions use it).

## Functions

| id | file (under packages/) | owner | patches | security-sensitive |
|---|---|---|---|---|
| `parse-dollars` | `shared/src/money.ts` | qwen | 0 | yes |
| `spent-by-category` | `shared/src/plans.ts` | qwen | 0 | no |
| `list-proposals` | `server/src/storage.ts` | qwen | 0 | yes |
| `list-rule-proposals` | `server/src/storage.ts` | qwen | 0 | yes |
| `read-plans` | `server/src/overview.ts` | qwen | 1 | yes |
| `propose-budget` | `server/src/plans.ts` | qwen | 0 | yes |
| `propose-goal` | `server/src/plans.ts` | qwen | 1 | yes |
| `approve-budget` | `server/src/plans.ts` | qwen | 1 | yes |
| `approve-goal` | `server/src/plans.ts` | qwen | 1 | yes |
| `reject-plan` | `server/src/plans.ts` | qwen | 0 | yes |
| `remove-budget` | `server/src/plans.ts` | qwen | 0 | yes |
| `remove-goal` | `server/src/plans.ts` | qwen | 0 | yes |
| `plans-report` | `server/src/plans.ts` | qwen | 0 | yes |
| `apply-plan-change` | `server/src/change-api.ts` | qwen | 0 | yes |
| `clear-plans` | `server/src/sample.ts` | qwen | 0 | no |
| `register-plan-tools` | `mcp/src/server.ts` | qwen | 0 | yes |
| `goal-summary` | `web/src/PlansSection.tsx` | qwen | 0 | no |
| `budget-suggestion` | `web/src/PlansSection.tsx` | qwen | 1 | yes |
| `goal-suggestion` | `web/src/PlansSection.tsx` | qwen | 2 | yes |
| `budget-table` | `web/src/PlansSection.tsx` | qwen | 0 | no |
| `goal-list` | `web/src/PlansSection.tsx` | qwen | 0 | yes |
| `plans-section` | `web/src/PlansSection.tsx` | qwen | 0 | no |

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| AC1 | yes, with the extra test edits below | `npm test` |
| AC2 | yes | `money.test.ts`, `plan-schemas.test.ts` |
| AC3 | yes | `shared/src/plans.test.ts`, the sample-data case in `server/src/plans.test.ts` |
| AC4 | yes | `server/src/plans.test.ts` (`proposeBudget`, `proposeGoal`) |
| AC5 | yes | `server/src/plans.test.ts` (approve, reject and remove) |
| AC6 | yes | `plans.test.ts`, `plans-http.test.ts` |
| AC7 | yes | `plans.test.ts` (damaged files), `plans-http.test.ts` |
| AC8 | yes | `plans-http.test.ts` |
| AC9 | yes | `mcp/src/server.test.ts`, `agent-restrictions.test.ts`. In the SDK test the approval calls the server's approve functions, not the HTTP route |
| AC10 | yes | `web/src/plans.test.tsx` |
| AC11 | yes | `sample.test.ts`, `sample-data.test.ts`, `bundle.test.ts` |
| AC12 | yes | the three docs |

## Tests

`npm test` (type check, then vitest): type check clean; **69 files, 1731 tests, all passed** (after review round 1). The project has no linter.

Existing tests changed: the renames, the tool count (including `chat.test.tsx`'s count of phrases, 10 to 13), the four
new overview fields, and `sample-data.test.ts`'s list of created files (now with `budgets.json` and `goals.json`).
AC1 didn't foresee that last one; it follows from the spec's sample data change.

- `plan-schemas.test.ts` passed against the skeleton, because the schemas are declarations I wrote, not stubs. All other
  new tests in the plan files failed against the stubs.
- One of my tests was wrong and is fixed: "counts an approved rule's category as spent" expected 100 cents; the rule
  also covers two other transactions of that merchant, so 800 is correct.

## Review responses

### Round 1

Code, security and UI passed. UX asked for one change.

- **UX 1, an incomplete or impossible goal date was saved as "no date":** fixed. `GoalSuggestion` checks the date
  input's `validity.badInput` on submit, sends nothing, and shows "Enter a full date, or clear the field for no date."
  as an alert linked to the field. A truly empty field still means null. New test in `web/src/plans.test.tsx`, which
  stubs `validity.badInput` (it failed first). It was not tried in a real browser. Done with one Qwen patch
  (`tasks/web-suggestions.round-1.md`); I added the `BAD_DATE` constant and the doc comment lines.
- **Suggestions from all four reviews:** not done, since none is required.

## Qwen

22 functions: 16 passed with no patch, 6 needed one patch, 0 fell back to Claude.

- Patched for behavior: `budget-suggestion`, `goal-suggestion` (focus not returned after Cancel; Edit and Cancel worked
  while saving).
- Patched for type errors only (tests already passed): `read-plans`, `propose-goal`, `approve-budget`, `approve-goal`.
- Model call errors, retried with tighter or split briefs: `overview` (bad tool-call JSON, then context overflow),
  `plans-1` (no code returned, then bad JSON; split into `plans-1a` and `plans-1b`).
- Process slip: one tool call was moved to the background while its Qwen calls were still running, and I started a
  second batch without noticing, so two implement calls overlapped for a few minutes (`plans-1`/`plans-2` with
  `plans-3` to `mcp`). Both batches wrote into `server/src/plans.ts` among other files. The later type check and full
  tests pass and no stub is left.
