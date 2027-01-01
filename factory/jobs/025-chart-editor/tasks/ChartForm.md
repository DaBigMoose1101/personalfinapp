target: packages/web/src/ChartForm.tsx
markers: chart-preview, chart-fields, chart-form

## Functions
```ts
// FACTORY:BEGIN chart-preview
/**
 * <div role="group" aria-label="Preview" className="chart-preview">, holding in order:
 * - <strong>: draft.title trimmed, or "Untitled chart" when that is empty;
 * - with spec = readDraft(draft).spec: when null,
 *   <p>Enter a number of months from 1 to 36 to see the preview.</p> and nothing more;
 * - otherwise data = chartData(chartDataSet(accounts, transactions), spec), computed in a
 *   useMemo, and `named` = { ...spec, title: "Preview" }: <p className="note">{chartNote({ id:
 *   "preview", spec: named, data })}</p> (left out when the note is ""), then
 *   <ChartBody spec={named} data={data} />.
 * Call the useMemo unconditionally (readDraft returns a new spec on every render, so depend on
 * draft, accounts and transactions). Makes no request.
 */
export function ChartPreview({
  draft,
  accounts,
  transactions,
}: {
  draft: ChartDraft;
  accounts: Account[];
  transactions: OverviewTransaction[];
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-preview
// FACTORY:BEGIN chart-fields
/**
 * The form's controls and error lines, as a fragment. Each control is inside its <label>, the
 * label's text first, in this order (all controlled by `draft`; every change calls
 * onDraft(newDraft) with a new object):
 * 1. "Title": <input type="text" ref={titleRef}>.
 * 2. "Group by": <select> with month "Month", category "Category", merchant "Merchant"; a change
 *    calls onDraft(withGroupBy(draft, value)).
 * 3. "Type": <select> with one option per allowedChartTypes(draft.groupBy): bar "Bar", line
 *    "Line".
 * 4. "Show": <select value={showKey(draft.show)}> with one option per
 *    allowedShows(draft.groupBy): value showKey(show), text SHOW_NAMES[that key]. A change sets
 *    `show` to the allowedShows entry with that key.
 * 5. "Months": <input type="text" inputMode="numeric">.
 * 6. "Category": <select>: value "" "All", then CATEGORIES without NOT_CHARTED, then
 *    `categories` (the user's own), each option's text categoryLabel(name).
 * 7. "Merchant": <select>: value "" "All", then each of `merchants`; when draft.merchant is not ""
 *    and not in `merchants`, one more option with value draft.merchant and the text
 *    `${draft.merchant} (no transactions)` (one string).
 * After the controls, for each key set in `problems`, <p role="alert">{message}</p>. Those for
 * title, months and merchant have id `${id}-title`, `${id}-months` and `${id}-merchant`, and
 * their control then has aria-invalid="true" and aria-describedby that id (otherwise neither
 * attribute). The duplicate line belongs to no control.
 * Label text: keep the <label> holding only its words and its control, so the accessible name is
 * the label text.
 */
export function ChartFields({
  draft,
  problems,
  id,
  categories,
  merchants,
  titleRef,
  onDraft,
}: {
  draft: ChartDraft;
  problems: ChartProblems;
  id: string;
  categories: Category[];
  merchants: string[];
  titleRef: RefObject<HTMLInputElement | null>;
  onDraft: (draft: ChartDraft) => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-fields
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
