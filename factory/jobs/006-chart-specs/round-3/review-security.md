VERDICT: PASS

## Required changes

None.

## Suggestions

None.

## Earlier rounds and rework

Rounds 1 and 2 had no required changes, and both round 1 suggestions are still in place: `saveChart` reads the data
before any write, and `GroupTable` row keys are prefixed.

`rework.md` asks for one fix, the overlapping labels when all values are negative. The round 2 to round 3 diff changes only
`packages/web/src/Chart.tsx` and `packages/web/src/charts.test.tsx`. The new code is arithmetic on label positions; the
label text is still `formatCents` output rendered as React text. It adds no input, route, request, logging or
dependency. The three new test cases use made-up values and check the distance between labels.

## What was checked

The production diff against `main` was read again, including every function in the build table.

- **Access:** agent routes need the agent's token and dashboard routes the dashboard's. HTTP tests cover a missing token,
  the other side's token, and a wrong Host, Origin and method for all five routes.
- **Paths:** chart ids must be UUIDs in the input and must be in the directory listing. The storage functions match them
  again before a write or delete, and tests check that path tricks touch no file.
- **Input and errors:** schemas are strict and bounded. Tests check that input errors and damaged-file errors don't
  repeat the contents.
- **Output:** titles, merchants and categories are rendered only as React text or attributes. `list_charts` returns title
  and merchant under `untrusted`.
- **Object keys:** groups use a `Map`, and labels are looked up with `Object.hasOwn`.
- **Privacy:** `/api/revision` returns only a counter, replies are `no-store`, and the token stays in a header. The
  production diff has no secrets and logs nothing.
- **Dependencies:** none added; `packages/shared/package.json` only gains an export.
- `npm test` was run: 50 files and 1097 tests passed, and the worktree was clean afterwards.
