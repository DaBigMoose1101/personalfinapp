target: packages/web/src/ChartForm.tsx
markers: chart-form

## Functions
```ts
// FACTORY:BEGIN chart-form
/**
 * A fragment of <form className="plan-form" noValidate aria-label={name}> and then
 * <ChartPreview draft accounts transactions />. name is "New chart" when chartId is undefined,
 * else `Edit chart ${the saved title}`: start.title as it was when the form opened.
 * State: the draft, starting as `start` (keep the first `start` too, in state; later `start`
 * props and live updates never change what is typed), and the problems, starting {}.
 * merchants = merchantOptions(transactions). The form holds <ChartFields> (id from useId();
 * titleRef) and then <button type="submit">Add chart</button> (editing: "Save chart") and
 * <button type="button">Cancel</button>, which calls onClose() and sends nothing. A change from
 * ChartFields sets the draft and clears the problems. The title input is focused once, when the
 * form opens.
 * While `saving`: the submit button has aria-disabled="true" (never disabled) and submitting (by
 * button or Enter) does nothing.
 * On submit (preventDefault), in this order:
 * 1. when saving: nothing;
 * 2. when editing and readDraft(draft).spec is sameChartSpec as readDraft(first start).spec:
 *    onClose(), nothing sent;
 * 3. problems = chartProblems(draft, charts, merchants, chartId === undefined); if it has any
 *    key, show them and send nothing;
 * 4. else clear the problems, remember the spec in a useRef, and call
 *    onChange("/api/charts/save", spec), or onChange("/api/charts/save", { ...spec, chartId })
 *    when editing (never a chartId key when adding).
 * A useEffect on [charts] calls onClose() only when a spec is remembered and `charts` holds it:
 * some chart is sameChartSpec as it (when editing, the chart with id chartId). So the form stays
 * open after a server error and after unrelated live updates.
 */
export function ChartForm({
  start,
  chartId,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onClose,
}: ChartFormProps): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-form
```

## Context
Top of the file: imports, NOT_CHARTED, ChartFormProps. ChartDraft, ChartProblems, readDraft, withGroupBy, merchantOptions, chartProblems: packages/web/src/chart-form.ts. CATEGORIES: packages/shared/src/categories.ts. chartData, chartDataSet, allowedShows, allowedChartTypes, showKey, sameChartSpec: packages/shared/src/charts.ts. ChartBody({ spec, data }) and chartNote({ id, spec, data }): packages/web/src/ChartsSection.tsx. categoryLabel: ./format.ts. Label markup example: <label>Title <input .../></label> (see packages/web/src/MetricsSection.tsx around line 465). React 19: <StrictMode> runs effects twice in development, so effects must be safe to repeat.

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-preview"), describe("chart-fields"), describe("chart-form").

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine. No inline styles (no style attribute). Render names and titles only as React children or attribute values, never HTML.
Keep thinking short and write the function directly.
