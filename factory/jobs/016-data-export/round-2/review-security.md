VERDICT: PASS

# Security and privacy review, 016-data-export, round 2

## Required changes

None.

## Suggestions

Both carried over from round 1, not taken by the builder, still non-blocking:

1. `packages/shared/src/export.test.ts`: no test has a long number in a merchant or an institution, so dropping `cleanMerchant` or the institution's `cleanBankText` from `transactionRows` would still pass. The code itself is correct.
2. `packages/server/src/xlsx.ts`, `escapeXml`: a literal `_xHHHH_` in bank text is decoded by Excel. This only affects display; the cell stays an inline string and never runs as a formula.

## What was checked

- **Since round 1:** the only change is a `margin-bottom` in `styles.css` and a test that reads that file. It has no security effect. Round 1 had no required changes from this review.
- **Function bodies** in `export.ts`, `exports.ts`, `xlsx.ts`, `server.ts`, `change-api.ts`, `mcp/server.ts`, `load.ts` and `ExportSection.tsx` were read again.
- **Paths and access:** file names come only from two `z.enum` values. The GET is reached after the dashboard token check, the POST is an agent path. Errors echo no value or unknown key.
- **Formulas and markup:** CSV text cells are prefixed before quoting; Excel text is always an escaped inline string, with no `<f>`.
- **Privacy:** bank text is masked, no ids are exported, the agent's reply has no data or full path, and `exportsDir` is only in the overview. Files are written through `writeFileAtomic` (0600, new folders 0700).
- **Dependencies:** none added.
- **Tests:** the export, xlsx, agent-restrictions and bundle test files were run: 114 passed. The full `npm test` was not rerun.
