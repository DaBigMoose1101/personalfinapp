# 016: Data export

## Summary
- `packages/shared/src/export.ts` (new, `./export`): the eight tables, `centsToDecimal`, `toCsv`. `agent-inputs.ts` gains `exportInput`; `agent-tools.ts` gains `export_data`; `Overview` gains `exportsDir`.
- `packages/server/src/xlsx.ts` and `exports.ts` (new); `GET /api/export` in `server.ts`, `POST /api/agent/export-data` in `change-api.ts`; `writeFileAtomic` accepts a Buffer; `parseQuery` is exported.
- `packages/mcp/src/server.ts`: the `export_data` tool.
- `packages/web`: `ExportSection.tsx` (new), `loadExport` in `load.ts`, the section in `App.tsx`, the chat phrase, a few CSS rules.
- Docs: README, architecture, `agent/AGENTS.md`.

## Functions
All tests pass; patch counts are in `functions.json`.

| id | file | owner | security-sensitive |
|---|---|---|---|
| cents-to-decimal | packages/shared/src/export.ts | qwen | no |
| export-file-name | packages/shared/src/export.ts | qwen | no |
| csv-cell | packages/shared/src/export.ts | qwen | yes: formula neutralizing |
| to-csv | packages/shared/src/export.ts | qwen | yes: CSV output |
| transaction-rows | packages/shared/src/export.ts | qwen | yes: masks bank text |
| account-rows | packages/shared/src/export.ts | qwen | yes: masks bank text |
| debt-rows | packages/shared/src/export.ts | qwen | yes: masks bank text |
| cash-flow-rows | packages/shared/src/export.ts | qwen | no |
| spending-rows | packages/shared/src/export.ts | qwen | no |
| plan-rows | packages/shared/src/export.ts | qwen | yes: merchant text |
| export-table | packages/shared/src/export.ts | qwen | no |
| escape-xml | packages/server/src/xlsx.ts | qwen | yes: untrusted text in XML |
| column-letters | packages/server/src/xlsx.ts | qwen | no |
| excel-date | packages/server/src/xlsx.ts | qwen | no |
| cell-xml | packages/server/src/xlsx.ts | qwen | yes: no formulas |
| sheet-xml | packages/server/src/xlsx.ts | qwen | yes: untrusted text |
| zip-archive | packages/server/src/xlsx.ts | qwen | no |
| to-xlsx | packages/server/src/xlsx.ts | qwen | yes: escapes sheet name, row limit |
| read-export-source | packages/server/src/exports.ts | qwen | yes: reads data files |
| build-export | packages/server/src/exports.ts | qwen | no |
| save-export | packages/server/src/exports.ts | qwen | yes: writes files |
| apply-export-change | packages/server/src/change-api.ts | qwen | yes: agent input |
| respond-to-export | packages/server/src/server.ts | qwen | yes: HTTP input and headers |
| register-export-tools | packages/mcp/src/server.ts | qwen | yes: agent tool |
| load-export | packages/web/src/load.ts | qwen | yes: token |
| save-blob | packages/web/src/ExportSection.tsx | qwen | no |
| export-section | packages/web/src/ExportSection.tsx | qwen | no |

## Acceptance criteria
| AC | status | shown by |
|---|---|---|
| AC1 | met | `npm test` exits 0. Existing tests changed only for the tool count, `exportsDir` and the new section (see notes). |
| AC2 | met | `packages/shared/src/export.test.ts` (all eight sets); `packages/server/src/export-sample.test.ts` (cash-flow and spending against the sample data). |
| AC3 | met | `export.test.ts`, describe `toCsv`. |
| AC4 | met | `export.test.ts`, describe `centsToDecimal`. |
| AC5 | met | `packages/server/src/xlsx.test.ts`. Opening a file in Excel or LibreOffice was not done: neither is installed here. |
| AC6 | met | The "masks long numbers" cases in `export.test.ts` and `xlsx.test.ts`. |
| AC7 | met | `packages/server/src/exports-http.test.ts`. |
| AC8 | met | `exports-http.test.ts` (POST) and `exports.test.ts`. |
| AC9 | met | `packages/mcp/src/export.test.ts`; `agent-restrictions.test.ts` passes with the twenty names from `AGENT_TOOL_NAMES`. |
| AC10 | met | `packages/web/src/export.test.tsx`. |
| AC11 | met | `bundle.test.ts` passes; no dependency added (only the `./export` entry in shared `package.json`); new tests use `mkdtemp` directories. |
| AC12 | met | `README.md`, `docs/architecture.md`, `agent/AGENTS.md`. |

## Tests
`npm test` (type check, then vitest): 108 test files passed, 2264 tests passed, 0 failed. The repo has no linter.

## Notes for reviewers
- Existing tests edited: tool count 19 to 20 (and `export_data` args in the "app is stopped" case of `mcp/src/server.test.ts`); `exportsDir` in Overview fixtures and expected objects; "Export" in two heading lists.
- One new HTTP refusal test (invalid JSON writes nothing) passed against the stubs, because the old code already refused it; it now first requires a working export.
- The `role="status"` line in the Export section is rendered only while it has text, so existing `getByRole("status")` queries stay unambiguous.
- My stub file for `export.ts` missed the `Account` type import; I added it.
- Excel reads a literal `_xHHHH_` sequence in a string as a character code. The writer does not escape it, and the spec does not ask for it, so a description holding such a sequence would show differently in Excel.
- Manual check still open: open an `.xlsx` in Excel or LibreOffice.

## Review responses
### Round 1
Code, security and UX passed with no required changes. UI asked for one:
1. No space between the export controls and the folder note: added `margin-bottom: 0.75rem` to `.export-form` in `styles.css`, with a test in `export.test.tsx` that failed first. CSS only, so no Qwen call. Not checked visually.

The non-blocking suggestions were not taken. Worth a later look: the `_xHHHH_` escape in Excel text, the always-rendered status region (a screen reader may miss the current one), no test with a long number in a merchant or institution, and no `try`/`finally` around the download.

## Qwen
27 functions: 22 passed first try, 5 passed after patches (`to-csv`, `export-table`, `escape-xml`, `excel-date` one each, for type errors; `zip-archive` two, for a wrong archive layout). No Claude fallbacks.
Two briefs had to be split: `export` (too many functions, then one reply ran out before writing anything) and `exports` (over the model's context after reading large files).
