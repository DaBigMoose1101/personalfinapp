VERDICT: CHANGES

`npm test` in the worktree passes (75 files, 1810 tests). Both items below were reproduced by calling the functions directly; no existing test catches them.

## Required changes

1. `packages/shared/src/forecast.ts:661-662` (`otherSpending`): `data.accounts.find(...)!` followed by `account.type` throws `TypeError: Cannot read properties of undefined (reading 'type')` when a negative, non-recurring transaction in the window has an `accountId` that is not in `data.accounts`. That takes down `cashForecast`, and so `/api/overview` (the whole dashboard) and `/api/agent/forecast`. The spec says unknown accounts count with their amount, and `cashEffect` and `groupByName` already handle them (lines 126-141 and 216-217).
   Fix: look the account up once per transaction and pass `account?.type` to `cashEffect` (this also removes the duplicate `find` on lines 654 and 661). Add a `cashForecast` test with a spending transaction on an unknown account that checks `otherCents` includes it.

2. `packages/shared/src/forecast.ts:464-469` (`recurringDates`): a late item can return the same date twice. `recurringDates({ every: "week", days: [], lastDate: "2026-03-01" }, "2026-03-14", "2026-03-22")` gives `["2026-03-15", "2026-03-15", "2026-03-22"]`, because the moved first date (asOf + 1) equals the second scheduled date, which is kept. The function's contract says no duplicates. `cashForecast` cannot reach this today, since the grace periods end an item first, but the function is exported and a longer grace period would count a bill twice.
   Fix: drop later dates that are not after the moved date (`scheduled.slice(1).filter(d => d > movedDate)`), and add this case to the "moves a late first date" test.

## Suggestions

- `forecast.ts:837` and `:727`: every forecast test uses a `V` that divides evenly by the window, so swapping `Math.round` for `floor` or `ceil` in either place would pass. One case with a fractional daily figure would pin the rounding.
- `forecast.ts:319`: the half-month mean-gap limits (14.5 and 16, inclusive) have no boundary tests.
- `forecast.ts:156-158` (`nameOf`): for an empty cleaned description, `words` is `[""]`, so it returns `""` rather than the documented `null`. The caller's `!name` check hides it; splitting with `.filter(Boolean)` would match the contract.
- `forecast.ts:898` and `:920`: detection runs twice for an available forecast. Calling `detectItems` once and deriving `recurring` from it would be enough.
