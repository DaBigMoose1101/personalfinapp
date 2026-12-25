# 017: Statement import

## Summary

Branch `factory/017-statement-import`, five commits (skeleton and tests, implementation, round 1 tests, round 1 fixes, round 2 fixes).

- `packages/shared/src/statement.ts` (new, exported as `./statement`): CSV and statement-line reading, duplicates, past imports.
- `packages/shared/src/agent-inputs.ts`: `saveImportInput`, `removeImportInput`.
- `packages/server`: `pdf-worker.ts`, `pdf-text.ts`, `imports.ts` (new), `fake-pdf.ts` (test helper); `change-api.ts` (two routes);
  `server.ts` (`POST /api/import/pdf`, the 2 MiB limit for save, `readBodyBytes` under `readBody`). New dependency `unpdf` 3.1.0, exact.
- `packages/web`: `ImportSection.tsx`, `import-form.ts` (new), `load.ts` (`loadPdfLines`), `App.tsx` (section, note), `styles.css`.
- `packages/mcp`: notice text. README.md and `docs/architecture.md` updated.

## Choices the spec did not settle (for reviewers)

- **Running balance on a card or loan:** the balance is what is owed, so a rise means money out. The spec's wording ("equals plus or
  minus the amount") does not say, and reading a rise as money in would turn card purchases into income.
- **"Amounts are in" select** (one column, or separate out and in): needed to choose split columns when the guess is wrong or missing.
- **Sandbox note:** the added words appear only when an imported account exists, as in sample.
- Counts of one read "1 transaction", as elsewhere in the dashboard.
- `readPdfLines` takes an optional second argument (the limits), so tests can inject them.
- `unpdf` has optional peers (`pdfjs-dist`, `@napi-rs/canvas`); neither is installed. It gives text positions, so the fallback in the spec was not needed.

## Functions

| id | file | owner | patches | security-sensitive |
|---|---|---|---|---|
| parse-statement-amount | packages/shared/src/statement.ts | qwen | 3 | yes |
| iso-date | packages/shared/src/statement.ts | qwen | 2 | no |
| parse-statement-date | packages/shared/src/statement.ts | qwen | 1 | yes |
| delimiter-of | packages/shared/src/statement.ts | qwen | 0 | yes |
| parse-csv | packages/shared/src/statement.ts | qwen | 1 | yes |
| clean-description | packages/shared/src/statement.ts | qwen | 0 | yes |
| find-header | packages/shared/src/statement.ts | qwen | 1 | no |
| longest-text-column | packages/shared/src/statement.ts | qwen | 1 | no |
| guess-columns | packages/shared/src/statement.ts | qwen | 1 | no |
| guess-csv-mapping | packages/shared/src/statement.ts | qwen | 0 | no |
| csv-rows | packages/shared/src/statement.ts | qwen | 1 | yes |
| leading-date | packages/shared/src/statement.ts | qwen | 2 | yes |
| trailing-money | packages/shared/src/statement.ts | qwen | 2 | yes |
| heading-direction | packages/shared/src/statement.ts | qwen | 1 | no |
| resolve-year | packages/shared/src/statement.ts | qwen | 0 | no |
| statement-direction | packages/shared/src/statement.ts | qwen | 0 | no |
| statement-rows | packages/shared/src/statement.ts | qwen | 1 | yes |
| full-dates | packages/shared/src/statement.ts | qwen | 2 | yes |
| guess-statement-end | packages/shared/src/statement.ts | qwen | 2 | no |
| duplicate-rows | packages/shared/src/statement.ts | qwen | 1 | no |
| is-imported-account | packages/shared/src/statement.ts | qwen | 0 | yes |
| list-imports | packages/shared/src/statement.ts | qwen | 1 | yes |
| page-lines | packages/server/src/pdf-worker.ts | qwen | 1 | yes |
| failure-reason | packages/server/src/pdf-worker.ts | qwen | 0 | yes |
| extract-lines | packages/server/src/pdf-worker.ts | qwen | 1 | yes |
| read-pdf-lines | packages/server/src/pdf-text.ts | qwen | 2 | yes |
| months-of | packages/server/src/imports.ts | qwen | 0 | no |
| save-import | packages/server/src/imports.ts | qwen | 1 | yes |
| remove-import | packages/server/src/imports.ts | qwen | 2 | yes |
| apply-import-change | packages/server/src/change-api.ts | qwen | 0 | yes |
| respond-to-pdf | packages/server/src/server.ts | qwen | 0 | yes |
| load-pdf-lines | packages/web/src/load.ts | qwen | 0 | yes |
| account-choice | packages/web/src/import-form.ts | qwen | 1 | no |
| is-pdf-file | packages/web/src/import-form.ts | qwen | 0 | no |
| column-names | packages/web/src/import-form.ts | qwen | 0 | no |
| mapping-complete | packages/web/src/import-form.ts | qwen | 0 | no |
| preview-rows | packages/web/src/import-form.ts | qwen | 1 | no |
| use-import-file | packages/web/src/import-form.ts | qwen | 1 | yes |
| summary-text | packages/web/src/import-form.ts | qwen | 0 | no |
| skipped-text | packages/web/src/import-form.ts | qwen | 0 | no |
| balance-cents | packages/web/src/import-form.ts | qwen | 0 | no |
| save-request | packages/web/src/import-form.ts | qwen | 1 | yes |
| account-fields | packages/web/src/ImportSection.tsx | qwen | 1 | no |
| csv-controls | packages/web/src/ImportSection.tsx | qwen | 2 | no |
| preview-table | packages/web/src/ImportSection.tsx | qwen | 1 | yes |
| past-imports | packages/web/src/ImportSection.tsx | qwen | 2 | yes |
| import-section | packages/web/src/ImportSection.tsx | qwen | 4 | no |
| data-note | packages/web/src/App.tsx | qwen | 0 | no |

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm test` exits 0. Existing tests changed: section heading lists (`App.test.tsx`, `changes.test.tsx`) and the notice (`mcp/src/server.test.ts`) |
| 2 | yes | `statement.test.ts`: parseStatementAmount, parseStatementDate |
| 3 | yes | `statement.test.ts`: parseCsv, guessCsvMapping, csvRows |
| 4 | yes | `statement.test.ts`: statementRows, guessStatementEnd |
| 5 | yes | `statement.test.ts`: duplicateRows and listImports |
| 6 | yes | `pdf-text.test.ts` (real worker; password case is an encrypted PDF built in `fake-pdf.ts`) |
| 7 | yes | `import-http.test.ts` |
| 8 | yes | `imports.test.ts`: saveImport |
| 9 | yes | `imports.test.ts`: removeImport |
| 10 | yes | `web/src/import.test.tsx` |
| 11 | yes | `bundle.test.ts` (no zod); `grep -ci "pdfjs\|unpdf"` on the built JavaScript gives 0; `git diff main -- '**/package.json'` shows only `unpdf` |
| 12 | yes | README.md "Import a statement", `docs/architecture.md` "Import" |

## Tests

`npm test` (type check and vitest): exit 0, 113 files and 2480 tests passed. `npm run build` succeeds. A plain `node` run of
`readPdfLines` outside vitest also returned the expected line. The repo has no linter.

**Not checked:** real bank statements (PDF layouts vary; the spec leaves this as a manual check), and the dashboard in a real browser.

## Review responses

### Round 1

Every required change was made. Each has a test that failed before the fix (`git log`: tests committed first).

| Review | Required change | What was done |
|---|---|---|
| code 1, ux 1 | Bad balance on an existing account silently kept the old one | `saveRequest` returns the amount error |
| code 2 | Flipping an unticked duplicate ticked it | A new edit starts from `{}` |
| code 3 | File input remounted on every choice | The key changes only after a finished import |
| code 4 | `choose(null)` left a read running | It counts the call and clears `loading` first |
| code 5 | `$` accepted anywhere in an amount | Only at the start or after a sign or "(" |
| code 6 | `CR`/`DR` taken out of descriptions | Joined only to a money token before it |
| code 7 | `removeImport` dropped unrelated empty accounts | Only this import's accounts |
| security 1 | PDF memory limit covered only the JS heap | The main thread stops the worker when process memory grows over 1 GB (`PdfLimits.rssMb`), checked every 50 ms; tested with a small inflating PDF; docs and comment corrected |
| ui 1, 3, 4, 5 | Label spacing, amount header, date and description cells, "Show more" placement | As asked |
| ui 2 | Long names widen the page | CSS as asked (no test: jsdom has no layout) |
| ui 6 | End date outside a form row | Wrapped in `.import-form` |
| ui 7 | Past imports list style | `ul.rules`, description in a `span` |
| ux 2 | "Remove" deleted at once | Inline confirm with Remove and Cancel; focus to Cancel, and back on cancel |
| ux 3 | PDF over 10 MB gave "Request too large" | Checked in the browser, with the next step in the message; nothing is sent |

The memory watch measures the whole process, so two PDFs read at once share the 1 GB. It is a backstop, not a hard cap: a file
can overshoot it between checks.

Suggestions taken: lowercase import ids only (security 2, code; `agent-inputs.ts`), the orphan-account and `choose(null)` points
(covered above), and the trailing space in "Remove ".

Suggestions not taken (none is required by the spec): skipping pre-1990 CSV rows; "Jan 5,2026" in `fullDates`; unused `_idx` and
no-op `map`; one PDF read at a time; clearing the balance on an account change; a hint for the blank balance; next-step text for
"No transactions were found"; clearing the form error on edit; focus after import or removal; richer checkbox names; counts in
duplicate "Remove" labels; summary margin and direction cell width. The pre-1990 one is the most user-visible: such a row makes the
whole save fail with "Invalid input".

Test changes of my own: "lists and removes an import" now confirms; the dashboard test stub now answers `/api/banks` with a bank
state (it sent the overview, which crashed the Banks section in the sandbox case).

**Not checked:** the UI changes in a real browser.

### Round 2 (rework.md)

| Required change | What was done |
|---|---|
| "Show more" touched "Import <n> transactions" (review-ui 1) | The Import button is in its own `.import-form.import-submit` row with a top margin. The test fails against the old component; spacing itself was not checked in a browser |
| `PastImports` returned before its hooks (review-code 1) | Both `useState` calls are above the return. No new test, as the review said |
| Unused `dollarUsed` (review-security suggestion 3) | Removed; the existing amount tests pass |

Other suggestions were left alone, as rework.md says. My first script adding this round's test, CSS rule and doc comment stopped on a
text mismatch before writing any of them; I noticed from `git status` after the patches and added them before committing.

## Qwen

- 48 functions, all written by Qwen; no Claude fallback. 23 needed no patch; 25 were patched (20 once, 5 twice; 30 function patches).
- Several `implement` calls wrote nothing or only part (server HTTP 500 on tool-call JSON, context exceeded, turn budget spent on reading).
  They were rerun with smaller briefs that pasted signatures and told Qwen not to read files. These reruns are not counted as patches.
- Many patches were only type errors from `noUncheckedIndexedAccess`.
- My mistake: the first four `implement` calls overlapped, because the shell tool moved each to the background and I started the next.
  Two of them edited the same file. Every marker was checked afterwards, and later calls ran strictly one at a time.
- Test fix on my side: a `BankUpdate` in `imports.test.ts` lacked `historyComplete`.
- Round 1: 11 functions got one more patch each (6 briefs); all passed on that attempt, with no fallback.
- Round 2: 3 functions got one more patch each (2 briefs); all passed, no fallback.
