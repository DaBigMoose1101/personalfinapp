# 010 build

## Summary

- New `packages/shared/src/forecast.ts` (detection, forecast), exported as `./forecast`; `forecastReport` in `reports.ts`.
- `Overview.forecast` (shared type, `server/src/overview.ts`).
- Agent: `forecastInput`, `GET /api/agent/forecast`, `get_forecast` (fourteen tools), chat phrase.
- New `packages/web/src/ForecastSection.tsx`, shown after "Money in and out".
- README and `docs/architecture.md`.

Claude wrote the wiring lines itself (the route branch in `agent-api.ts`, the tool registration and description in
`mcp/src/server.ts`, the `forecast:` line in `readOverview`, the JSX line in `App.tsx`, constants and types).

## Functions

| id | file | owner | security-sensitive |
|---|---|---|---|
| day-number | packages/shared/src/forecast.ts | qwen | no |
| day-date | packages/shared/src/forecast.ts | qwen | no |
| cash-effect | packages/shared/src/forecast.ts | qwen | no |
| name-of | packages/shared/src/forecast.ts | qwen | yes (bank text) |
| median-cents | packages/shared/src/forecast.ts | qwen | no |
| amount-fits | packages/shared/src/forecast.ts | qwen | no |
| group-by-name | packages/shared/src/forecast.ts | qwen | yes (bank text) |
| match-cadence | packages/shared/src/forecast.ts | qwen | no |
| days-of-month | packages/shared/src/forecast.ts | qwen | no |
| scheduled-dates | packages/shared/src/forecast.ts | claude-fallback | no |
| recurring-dates | packages/shared/src/forecast.ts | qwen | no |
| recurring-from | packages/shared/src/forecast.ts | qwen | no |
| detect-items | packages/shared/src/forecast.ts | qwen | no |
| detect-recurring | packages/shared/src/forecast.ts | qwen | no |
| other-spending | packages/shared/src/forecast.ts | qwen | no |
| expected-items | packages/shared/src/forecast.ts | qwen | no |
| assumptions | packages/shared/src/forecast.ts | qwen | no |
| build-forecast | packages/shared/src/forecast.ts | qwen | no |
| cash-forecast | packages/shared/src/forecast.ts | qwen | no |
| forecast-report | packages/shared/src/reports.ts | qwen | yes (bank text) |
| signed-amount | packages/web/src/ForecastSection.tsx | qwen | no |
| forecast-details | packages/web/src/ForecastSection.tsx | qwen | yes (bank text) |
| recurring-table | packages/web/src/ForecastSection.tsx | qwen | yes (bank text) |
| forecast-section | packages/web/src/ForecastSection.tsx | qwen | no |

`scheduled-dates` still failed the type check after two patches (`const year` that is reassigned); Claude changed
that one word to `let`.

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| AC1 | yes | `npm test`. See "Existing tests" below |
| AC2 | yes | `shared/src/forecast.test.ts`: "cashEffect", "dayNumber and dayDate" |
| AC3 | yes | `shared/src/forecast.test.ts`: the "detectRecurring" groups |
| AC4 | yes | `shared/src/forecast.test.ts`: "recurringDates" |
| AC5 | yes | `server/src/forecast-sample.test.ts` |
| AC6 | yes | `shared/src/forecast.test.ts`: "cashForecast" |
| AC7 | yes | `server/src/forecast-sample.test.ts` |
| AC8 | yes | `server/src/forecast-http.test.ts` |
| AC9 | yes | `mcp/src/forecast.test.ts`, `mcp/src/server.test.ts`, `server/src/agent-restrictions.test.ts` |
| AC10 | yes | `web/src/forecast.test.tsx`; relabeling in `server/src/forecast-http.test.ts`; placement in `web/src/App.test.tsx` |
| AC11 | yes | `server/src/forecast-http.test.ts` (file snapshot), `web/src/bundle.test.ts` |
| AC12 | yes | README.md "Cash forecast", `docs/architecture.md` |

### Existing tests

Changed for the tool count (13 to 14) and the new overview field (fixtures and expected objects). Also, the heading
lists in `App.test.tsx` and `changes.test.tsx` gained "Cash forecast", which the new section requires.

One of the new tests was wrong and was fixed: it rejected `/pending/`, which also matches "spending". It now rejects
`/are pending/`.

A few refusal tests of the new route and tool wiring would have passed against the stubs, so each was joined with a
successful call; after that all 77 new tests failed before implementation.

## Tests

`npm test` (type check, then vitest): 75 files and 1812 tests passed (after round 1). There is no linter script in the project.

## Review responses

### Round 1

| Required change (reviewer) | Done |
|---|---|
| Unknown account crashes `otherSpending` (code, security, UX) | `account?.type`, one lookup; new test "counts spending on an account that is no longer listed" |
| `recurringDates` can repeat a date (code) | Later dates must be after the moved one; case added to "moves a late first date" |
| Unstyled `h3` outranks `h2` (UI) | `h3` rule in `styles.css` |
| Lowest point and warning look like body text (UI) | Both have the `total` class |
| Dates wrap (UI) | `date` class on the date cells of all three tables |

Suggestions: long bank names now wrap (`name-cell` class; UI and UX). Not done, as optional: the rounding and
half-month boundary tests, `nameOf` returning "" instead of null for an empty description (the caller treats both
the same), and running detection once instead of twice.

The new class test covers the class names; nothing tests the CSS rules themselves, and I didn't look at the page in a browser.

## Qwen

24 functions: 13 passed first try, 10 passed after patches, 1 fell back to Claude. Several patches were only for
`noUncheckedIndexedAccess` type errors.

Process notes: two implement calls (forecast-3, forecast-4) were started at the same time by mistake; all stubs were
checked afterwards, forecast-3 reported three missing functions and they were redone as `forecast-3b`.
`forecast.patch-1` overflowed the model's context and was split into `patch-1a`, `1b` and `1c`.

Round 1: four functions patched once each, all passed.
