VERDICT: CHANGES

**Required changes**

1. packages/web/src/MetricsSection.tsx:241-258 (MetricSuggestion): Approve and Reject are sibling inline buttons in a `figure` with no whitespace, gap or margin between them (JSX drops the line breaks, and `.chart-card > button` only sets `margin-top`). They render touching, borders against each other, so the two opposite actions read as one control and are easy to mis-click. Other suggestions separate them with a flex `gap: 0.5rem` (`.rules li`). Fix: wrap the two in a flex container with `gap: 0.5rem; flex-wrap: wrap` and the same top margin (for example the existing `.bank-actions` pattern as a class of its own), or add a rule that spaces adjacent buttons in `.chart-card`.

2. packages/web/src/MetricsSection.tsx:164 (MetricResultView, grouped metric with no rows): `<p className="note">{monthsText}<p>Nothing to show for this period.</p></p>` nests a paragraph in a paragraph. This is invalid markup (React warns about it), and the message inherits the muted note style, so it looks like part of the date line, unlike the same message in Charts. Fix: return a fragment with two siblings, `<p className="note">{monthsText}</p>` and `<p>Nothing to show for this period.</p>`.

**Suggestions**

- packages/web/src/MetricsSection.tsx:577-584 and styles.css `.plan-form label`: "Only full months" inherits the column layout, so the checkbox sits stretched or centred under its text. A row layout (`flex-direction: row; align-items: center`) for this one label would look like a normal checkbox.
- packages/web/src/styles.css `.metric-value`: add `font-variant-numeric: tabular-nums`, or reuse `.total`, which the app already uses for a headline amount (1.25rem, tabular). The new 1.5rem is larger than every other figure and heading in the dashboard.
- packages/web/src/MetricsSection.tsx:326 (the `details`): there is no space between the "Add a metric" summary and the form's first field. A `margin-top` on the form inside `details`, as `.chart-card details .table-scroll` has, would help.
