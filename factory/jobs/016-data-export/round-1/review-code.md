VERDICT: PASS

`npm test` run in the worktree: type check clean, 108 files and 2263 tests passed.
I read every function body in the diff and found no correctness or security defect that blocks.
Money goes through integer arithmetic only, CSV neutralizing matches the spec's pattern and order,
XML text and the sheet name are escaped, no `<f>` is written, export file names come only from the
two enums, and the token stays in the header.

**Required changes**

None.

**Suggestions** (non-blocking)

1. `packages/server/src/xlsx.ts`, `escapeXml`: Excel decodes a literal `_xHHHH_` in a string, so bank text
   or a goal name holding that sequence displays differently. Replacing `_(?=x[0-9A-Fa-f]{4}_)` with `_x005F_`
   fixes it. The spec does not ask for this (noted in build.md), and it cannot create a formula.
2. `packages/web/src/ExportSection.tsx`, `handleDownload`: `running` and `busy` are reset only if nothing
   throws. If `saveBlob` threw, the button would stay disabled and the status would stay "Preparing the file..."
   until a reload. A `try`/`finally` (with an error message in a `catch`) would cover it.
3. `packages/server/src/exports.ts`, `buildExport`: it matches the row-limit error by the literal string that
   `xlsx.ts` also writes. A shared constant or error class would keep the two from drifting apart; the current
   test mocks `toXlsx`, so it would not notice.
