VERDICT: CHANGES

`npm test` in the worktree: type check clean, 101 files and 2164 tests passed.

## Required changes

1. `packages/web/src/MetricsSection.tsx`, `MetricResultView`, the branch with no rows and no rest (`return <p className="note">{monthsText}<p>Nothing to show for this period.</p></p>;`): a `<p>` is nested inside a `<p>`. This is invalid HTML, React reports it as a DOM nesting error, and the second paragraph inherits the note styling. Return two siblings, as the other branches do: `<><p className="note">{monthsText}</p><p>Nothing to show for this period.</p></>`. No test reaches this branch, which is why it passed. Add one to `packages/web/src/metrics.test.tsx`: a grouped metric with months, `rows: []` and `rest: null`, asserting the text and that the figure has no `p p` element.

2. `packages/shared/src/metrics.ts`, `groupRows`, inside `if (otherRows.length > 0)`: dead code left by the model. `const otherCents = otherRows.flatMap((r) => { const idx = rows.indexOf(r); ...; return []; });` is never used, `idx` is never used, and the comments are model chatter ("Let me re-derive from the original data", "Actually, I need to re-extract"). These stay after the FACTORY markers are stripped. Delete the `otherCents` block and those comments, keeping the `restNames` / `restCents` / `restPrevCents` code.

## Suggestions

- `MetricsSection.tsx`, `MetricForm.handleSubmit`: `submittedName` is only overwritten when the new name is not already saved. After a failed add of "A", then a submit of an existing name, a later "A" (for example an approved suggestion) resets the form although "A" was not the last name submitted. `setSubmittedName(taken ? null : trimmedName)` fixes it.
- `metrics.ts`, `metricSummary` / `MetricsSection.tsx`: the `of` wording is repeated in several switch branches; one lookup of `in`/`out`/`net` to its words would replace them (`let parts` can be `const`).
- `MetricResultView`: `hasRest` adds nothing, since `rest` is never set when `rows` is empty.
