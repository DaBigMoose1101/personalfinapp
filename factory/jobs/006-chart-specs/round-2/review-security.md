VERDICT: PASS

## Required changes

None.

## Suggestions

None.

## Round 1 points

Round 1 had no required changes. Both suggestions were taken:

1. `packages/server/src/charts.ts` (`saveChart`): the data is now read once and `hasData` computed before any write, so a
   damaged data file can't leave a chart saved behind a 500. The new test damages each of four files, for both a new and
   a replaced chart, and compares every file before and after.
2. `packages/web/src/ChartsSection.tsx` (`GroupTable`): row keys are now `name:<name>`, `none` and `rest`, so bank text
   can't collide with the app's own rows. The new test uses merchants named `__rest__`, `rest`, `none` and `No merchant`.

## What was checked

- **Round 1 fixes:** the whole diff between the two builds was read. Apart from the two fixes above it changes
  drawing layout, styles, doc comments and the `save_chart` description. It adds no route, right, dependency or logging.
- **Access:** the agent routes need the agent's token and the dashboard routes the dashboard's. HTTP tests cover a missing
  token, the other side's token, and a wrong Host, Origin and method for all five routes.
- **Paths:** chart ids must be UUIDs in the input, must be in the directory listing, and are matched again before a write
  or delete. The tests compare files after path tricks such as `../rules`.
- **Input and errors:** schemas are strict and bounded. Tests check that input errors and damaged-file errors don't repeat
  the contents.
- **Output:** titles, merchants and categories are rendered only as React text or attributes. `list_charts` returns title
  and merchant under `untrusted`.
- **Object keys:** groups use a `Map`, and labels are looked up with `Object.hasOwn`.
- **Privacy:** `/api/revision` returns only a counter, replies are `no-store`, and the token stays in a header. The diff
  has no secrets or real financial data, and no new dependencies.
- Every production function body in the build table was read again. `npm test` was run: 50 files and 1094 tests passed,
  and the worktree was clean afterwards.
