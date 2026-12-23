VERDICT: CHANGES

`npm test`: type check and 1084 tests pass (50 files); the worktree is clean afterwards.

## Required changes

1. `packages/server/src/charts.ts:89-113` (`saveChart`): partial failure. The chart is written
   (`writeChart`) before the data is read for `hasData` (`readDataSet`). With no `merchant` filter,
   a damaged `accounts.json`, `labels.json`, `rules.json` or transaction month makes the call fail
   (500) after the chart has been created, or after the old chart was already overwritten. The
   agent is told the save failed when it did not.
   Fix: call `readDataSet(dir)` once, before any write, use it for the merchant check, and compute
   `hasData` from it before `writeChart`. This also removes the three copied `hasData` blocks and
   the second read. Add a test: damage a data file, save without `merchant` (new and with
   `chartId`), expect a rejection and unchanged chart files.

2. `packages/web/src/ChartsSection.tsx:126-141` (`GroupTable`): row keys can collide. The rest row
   has key `"__rest__"`, and a merchant (bank text) or custom category with that exact name gets the
   same key. React then has duplicate keys and can duplicate or keep stale rows on a live update.
   The function's own comment asks for "Unique keys, also for a merchant named like the rest row".
   Fix: prefix the keys (for example `name:${point.name}`, `none` for null, `rest`), or use the row
   index. Add a test with a point named `__rest__` plus a `rest` row that fails on a duplicate key
   (for example by spying on `console.error`).

## Suggestions

- Doc comments that stay after the FACTORY markers are stripped now contradict themselves:
  `packages/mcp/src/server.ts:113` still says "exactly seven tools" (then "Ten tools in all");
  `packages/server/src/change-api.ts` still says "the other five"; in `packages/server/src/sample.ts`
  step 5 sits after "Resolves to the generated data"; the `Dashboard` comment in
  `packages/web/src/App.tsx` appends the Charts section after "in that order". Folding the additions
  into the existing text would read better.
- `packages/web/src/Chart.tsx` value labels: amounts of about $1,000,000 and up may be clipped by the
  90-unit left margin, and labels can overlap when the highest or lowest value is close to zero.
  Not checked in a real browser.
