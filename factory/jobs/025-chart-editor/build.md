# 025: Make and adjust charts

## Summary
- shared/charts.ts: allowedShows, allowedChartTypes, showKey, chartDataSet; sameChartSpec moved here unchanged (server/charts.ts re-exports it).
- server/change-api.ts: POST /api/charts/save (dashboard token only).
- web: new chart-form.ts and ChartForm.tsx; ChartsSection.tsx gains add, edit, preview and remove confirmation; CashFlowSection.tsx gains the adjustable chart; App.tsx puts it first on Analysis; Chart.tsx gains SHOW_NAMES; styles.css.
- README.md and docs/architecture.md.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| allowed-shows | packages/shared/src/charts.ts | qwen | no |
| allowed-chart-types | packages/shared/src/charts.ts | qwen | no |
| show-key | packages/shared/src/charts.ts | qwen | no |
| chart-data-set | packages/shared/src/charts.ts | qwen | yes (ids from bank data used as keys) |
| apply-chart-save | packages/server/src/change-api.ts | qwen | yes (write route, outside input) |
| draft-of | packages/web/src/chart-form.ts | qwen | no |
| with-group-by | packages/web/src/chart-form.ts | qwen | no |
| read-draft | packages/web/src/chart-form.ts | qwen | yes (typed input) |
| merchant-options | packages/web/src/chart-form.ts | qwen | yes (bank text) |
| chart-problems | packages/web/src/chart-form.ts | qwen | no |
| cash-flow-points | packages/web/src/CashFlowSection.tsx | qwen | no |
| cash-flow-chart | packages/web/src/CashFlowSection.tsx | qwen | no |
| chart-body | packages/web/src/ChartsSection.tsx | qwen | yes (renders bank text) |
| chart-remove | packages/web/src/ChartsSection.tsx | qwen | yes (deletes a chart) |
| chart-preview | packages/web/src/ChartForm.tsx | qwen | yes (renders bank text) |
| chart-fields | packages/web/src/ChartForm.tsx | qwen | yes (renders bank text) |
| chart-form | packages/web/src/ChartForm.tsx | qwen | yes (sends changes) |
| chart-figure | packages/web/src/ChartsSection.tsx | qwen | no |
| charts-section | packages/web/src/ChartsSection.tsx | qwen | no |

## Acceptance criteria
- AC1 met: `npm test` passes; no package.json or lockfile change; web/src/bundle.test.ts (no zod) passes.
- AC2 met: shared/src/chart-choices.test.ts, "agrees with the schema for every type, grouping and show".
- AC3 met: server/src/chart-save-http.test.ts, "chart-data-set against the server".
- AC4 met: same file, "apply-chart-save (AC4)". A refused save writes nothing, but the revision still goes up by one, because the existing queue counts every settled task, failed ones too.
- AC5 met: web/src/chart-form.test.ts.
- AC6 to AC11 met: web/src/chart-editor.test.tsx.
- AC12 met: web/src/cash-flow-chart.test.tsx; section order in App.test.tsx, changes.test.tsx, pages-app.test.tsx.
- AC13 met: hostile-text tests in chart-editor.test.tsx. Checked by hand in headless Firefox at 320px with sample data and a 120-character merchant: scrollWidth stayed 320 with the add form open and through edit and remove. The same run added and removed a real chart and saw focus move as described.
- AC14 met: README.md ("Pages", "Charts") and docs/architecture.md.

## Tests
`npm test` (type check, then vitest): 149 files, 3738 tests, all passed (after round 1). The project has no linter.

## Choices and departures (for reviewers)
- The "You already have this exact chart." alert is not tied to a control (no aria-invalid): it belongs to no single field.
- Any field change clears the shown problems.
- chart-form.ts also exports chartProblems and the message constants, which the spec's list doesn't name.
- ChartBody holds the drawing and numbers only; the note stays in the figcaption, so saved charts have the same DOM as before. The preview renders the note itself.
- Written by me, not Qwen (wiring, not function bodies): the moved sameChartSpec, the dispatch line and CHANGE_PATHS entry, the CashFlowChart line in CashFlowSection, App.tsx order and props, constants, styles, docs.
- My tests that were wrong and fixed: the receipt fixture in chart-save-http.test.ts was invalid; it also expected an unchanged revision after a refused save; the order assertion in App.test.tsx counted Home's headings.
- Existing tests changed: section order (App, changes, pages-app, and chat.test.tsx, whose "chat is first" case now expects it second), new props and empty text (charts.test.tsx), the added removal step (charts.test.tsx, live.test.tsx).

## Review responses
### Round 1 (code, security and UX passed; UI asked for changes)
All three were CSS only (`styles.css`), so no Qwen call. A test for each was added in `web/src/chart-styles.test.ts` and failed before the fix. Gaps measured in headless Firefox at 320px:
1. No space below "Add a chart": the button and the section's notes now have 1rem below them (16px to the first card).
2. Chart and table touching without a legend: 0.75rem between them (12px).
3. "Edit" stranded beside the remove confirmation: the confirmation takes its own row, under "Edit" (screenshot checked).

Suggestions were not taken up. Worth knowing: the `useMemo` in `ChartPreview` recomputes on every render because `spec` is in its dependencies (output is correct), and the table rules for `.chart-card` don't reach the add form's preview.

## Qwen
19 functions: 12 passed first try, 7 passed after one patch, 0 fell back to Claude. The first ChartForm.tsx brief (3 functions) ran out of output and wrote nothing; split into two briefs, it worked.
