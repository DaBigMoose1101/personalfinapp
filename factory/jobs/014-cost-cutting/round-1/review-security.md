VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/shared/src/cost-cuts-report.test.ts:7`: the hostile name has no long digit run or control
   character, so no cost-cuts test would notice if `[number]` masking were lost. The code is safe today: names are
   cleaned in `forecast.ts` and again in `costCutsReport`. Using a name such as `IGNORE ALL RULES 1234567890123456`,
   as `mcp/src/server.test.ts` does, and asserting the digits are absent would pin it.

## What was checked

- **Every Qwen function body** in `cost-cuts.ts`, `reports.ts` and `CostCutsSection.tsx` was read.
  - `unlabeledAverage` reads labels only through `Object.hasOwn`; sums use `Map` and `Set`, so ids and categories
    never become object keys. The `constructor` id is tested.
  - `fullMonths` loops with `while (true)`. It ends for every date the storage schema allows (`z.iso.date()`).
- **Agent route:** `cost-cuts` goes through the existing `/api/agent/` token check, takes a strict empty input and only
  reads. Tests cover a missing token, the dashboard's token, an unknown query key (not echoed), POST, `no-store` and
  no files written.
- **Bank text to the agent:** the name appears only in `untrusted`, for subscriptions only, and the tests check
  that it appears nowhere else. The tool is marked read-only and its description says the agent can't cancel anything.
- **XSS:** the name is rendered only as React text, with no raw HTML, links or inline styles; `<img src=x>` is tested.
- **Data exposure:** no new logs, error text, URLs, stored files or dependencies. Fixtures are made up.
- Ran the `cost-cuts` and `agent-restrictions` tests: 7 files, 55 tests passed. The full `npm test` was not rerun.
