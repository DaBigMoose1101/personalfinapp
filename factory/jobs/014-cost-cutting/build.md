# 014: Cost-cutting recommendations: build

## Summary
The dashboard has a "Ways to cut costs" section after "Spending by category", and there is a
seventeenth tool, `get_cost_cuts`, which only reads.

- `packages/shared`: new `cost-cuts.ts` (exported as `./cost-cuts`), `costCutsReport`, input, tool name, overview field.
- `packages/server`: `GET /api/agent/cost-cuts`; `costCuts` in the overview.
- `packages/mcp`: the tool. `packages/web`: `CostCutsSection.tsx`, chat phrase. No new CSS.
- `README.md`, `docs/architecture.md`.

I wrote the wiring (types, constants, input schema, tool registration and description, route branch, call sites, docs).
All function bodies are Qwen's. FACTORY markers are left in.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| monthly-amount | packages/shared/src/cost-cuts.ts | qwen | no |
| full-months | packages/shared/src/cost-cuts.ts | qwen | no |
| subscription-cuts | packages/shared/src/cost-cuts.ts | qwen | yes (bank text) |
| category-cuts | packages/shared/src/cost-cuts.ts | qwen | no |
| fee-cuts | packages/shared/src/cost-cuts.ts | qwen | no |
| unlabeled-average | packages/shared/src/cost-cuts.ts | qwen | yes (ids used as keys) |
| sort-cuts | packages/shared/src/cost-cuts.ts | qwen | no |
| cost-cuts | packages/shared/src/cost-cuts.ts | qwen | no |
| cost-cuts-report | packages/shared/src/reports.ts | qwen | yes (bank text to the agent) |
| cut-title | packages/web/src/CostCutsSection.tsx | qwen | yes (bank text) |
| cuts-table | packages/web/src/CostCutsSection.tsx | qwen | yes (bank text) |
| cost-cuts-section | packages/web/src/CostCutsSection.tsx | qwen | no |

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| AC1 | yes | `npm test`. Existing tests changed only for the overview field, the section heading and the tool count (16 to 17) |
| AC2 | yes | `shared/src/cost-cuts.test.ts` "works out the example" |
| AC3 | yes | `cost-cuts.test.ts` (cadences, 499/500, zero/negative lowest month, tie, refunds, ended, not counted twice, excluded categories, sort, inputs unchanged) |
| AC4 | yes | `cost-cuts.test.ts` (`fullMonths`, no transactions, one full month, `constructor`) |
| AC5 | yes | `server/src/cost-cuts-sample.test.ts` |
| AC6 | yes | `shared/src/cost-cuts-report.test.ts`, `server/src/cost-cuts-http.test.ts` |
| AC7 | yes | `mcp/src/cost-cuts.test.ts` (seventeen tools, call, read-only); `server/src/agent-restrictions.test.ts` (chat is offered all tools) |
| AC8 | yes | `web/src/cost-cuts.test.tsx` |
| AC9 | yes | README.md and docs/architecture.md diff (no automated test) |

## Tests
`npm test` (type check, then vitest): type check clean, 94 files and 2034 tests passed.
The project has no linter. The 40 tests in the new files all failed against the stubs.
The dashboard was not looked at in a real browser.

## Test changes after the skeleton commit
- `chat.test.tsx` (distinct phrase count 17) and `changes.test.tsx` (heading list): existing tests I had missed.
- `cost-cuts.test.tsx`: added a check that "No savings found" is a plain `<p>`, as the spec says; Qwen had given it `total`.

## Note for review
`unlabeledCents` follows spec step 6 literally: an older, unlabeled transaction of a detected subscription counts in it,
as well as being covered by the subscription's cut. It never enters `totalCents` twice.

## Review responses
### Round 1
Required (code review):
1. `unlabeledAverage` could return `-0`: done. Added a 1 cent refund case to `cost-cuts.test.ts` that failed first, then
   Qwen patched the return to `avg > 0 ? avg : 0` (`tasks/cost-cuts.round-1.md`).

Security, UI and UX reviews passed with no required changes.

Suggestions:
- README line rewrapped: done.
- Hostile name with a long digit run in `cost-cuts-report.test.ts`, to pin `[number]` masking: done (passes on the current code).
- Simplifying `categorySums`/`feeSums` and `filteredData` in `costCuts`: not done; behaviour is unaffected.
- Narrow-screen table width and saying the columns are monthly: not done; layout and column names follow the spec.
- Leaving subscription ids out of `unlabeledCents`: not done; it changes spec step 6, so it needs a spec decision.

## Qwen
12 functions: 8 passed first try, 4 were patched (one of them again in review round 1) (`full-months` and `unlabeled-average` type errors only;
`cost-cuts-section` type errors and the class above; `category-cuts` type errors, then the tie for lowest month),
0 fell back to Claude. The first `implement` call on `cost-cuts.md` stopped on a model server HTTP 500
(unparseable tool call) after writing `monthly-amount`; rerunning it for the other seven worked.
