VERDICT: PASS

# Security and privacy review, 016-data-export, round 1

## Required changes

None.

## Suggestions

1. `packages/shared/src/export.test.ts` (transactions and rules cases): masking is tested for account names, debt names and descriptions, but no test has a long number in a merchant or in an institution. Dropping `cleanMerchant` from `transactionRows` (`export.ts`) would still pass. Add a merchant such as `SHOP 123456789012` to the transactions case, and one to the rules case. The code itself is correct.
2. `packages/server/src/xlsx.ts`, `escapeXml`: a literal `_xHHHH_` in bank text is decoded by Excel (the builder noted this). The cell is still an inline string, so `_x003D_1+1` is shown as text and never runs as a formula. This is a display matter, not an injection. Writing the leading `_` as `_x005F_` would keep the text exact.

## What was checked

- **Every new function body was read**, the security-sensitive ones line by line.
- **Paths:** the file name is built only from two `z.enum` values, in both routes and the tool. `../x` is refused and writes nothing (tested).
- **Access:** `GET /api/export` sits behind the dashboard token, and the POST behind the agent token; each refuses the other's (tested). Host, Origin and method checks run first, as for the other routes. The body limit applies to the POST.
- **Replies:** errors never echo a value or an unknown key. The agent's reply has only the data set, format, relative name and row count. `exportsDir` appears only in `readOverview`, which is used only for dashboard replies.
- **CSV:** the formula prefix is applied before quoting, covers the full-width forms and leading whitespace, and applies to every text column. Quoting covers `;` and tab as well.
- **Excel:** all text goes through `escapeXml`; no `<f>` is written; the sheet name is escaped.
- **Masking:** account, institution, merchant and description text is cleaned (masked before it is cut). Goal names are already restricted to cleaned text by their schema. No ids are exported.
- **Storage:** exports go through `writeFileAtomic` (0600 files, 0700 for folders it creates); no temporary file is left. The README says the files are unencrypted and stay until deleted.
- **Web:** the token is only in the header; the folder path is rendered as React text; the object URL is revoked.
- **Dependencies and secrets:** no dependency added, and no secrets or real financial data in the fixtures. The new code logs nothing.
- **Tests:** the six new export test files that cover these functions were run: 95 passed. The full `npm test` was not rerun.
