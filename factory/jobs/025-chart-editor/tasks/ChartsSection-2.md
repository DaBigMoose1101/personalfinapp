target: packages/web/src/ChartsSection.tsx
markers: chart-figure, charts-section

## Functions
```ts
// FACTORY:BEGIN chart-figure
/**
 * <figure className="chart-card">. While not editing, in order:
 *   <figcaption><strong>{spec.title}</strong>
 *     <p className="note">{chartNote(chart)}</p>   (left out when the note is "")
 *   </figcaption>
 *   <ChartBody spec={chart.spec} data={chart.data} />
 *   <div className="chart-actions">
 *     <button type="button" aria-label={`Edit chart ${spec.title}`}>Edit</button>
 *     <ChartRemove title={spec.title} saving onRemove />
 *   </div>
 * onRemove calls onChange("/api/charts/remove", { chartId: chart.id }) and then onRemoved().
 * While editing, the figure holds only <ChartForm start={draftOf(chart.spec)} chartId={chart.id}
 * charts accounts transactions categories saving onChange onClose />. "Edit" starts editing;
 * onClose stops it, and focus then returns to the "Edit" button (a ref flag and a useEffect; no
 * focus on first render). "Edit" works while saving.
 */
export function ChartFigure({
  chart,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onRemoved,
}: Props & { chart: OverviewChart; onRemoved: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-figure
// FACTORY:BEGIN charts-section
/**
 * <section aria-labelledby="charts-heading">
 *   <h2 id="charts-heading" tabIndex={-1}>Charts</h2>
 * then, under the heading:
 * - while the add form is open: <ChartForm start={NEW_CHART} (no chartId) charts accounts
 *   transactions categories saving onChange onClose />;
 * - else, with charts.length >= MAX_CHARTS:
 *   <p className="note">You have 20 charts, the most allowed. Remove one to add another.</p>
 *   (one string, with MAX_CHARTS for the 20);
 * - else <button type="button">Add a chart</button>, which opens the form.
 * Then, with no charts, <p className="note">No charts yet. Add one, or ask your agent, such as
 * "chart my dining spending by month".</p> (straight double quotes, one string), else one
 * <ChartFigure key={chart.id}> per chart, in order, with all the props and onRemoved, which
 * focuses the heading.
 * Closing the add form (onClose) returns focus to "Add a chart"; if that button is not there (the
 * limit was reached), to the heading. Use refs and a useEffect; no focus on first render. An open
 * add form stays open when the limit is reached by a live update.
 */
export function ChartsSection({ charts, accounts, transactions, categories, saving, onChange }: Props): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END charts-section
```

## Context
Same file: Props, chartNote, ChartBody, ChartRemove. ChartForm's props: ChartFormProps in packages/web/src/ChartForm.tsx. draftOf and NEW_CHART: packages/web/src/chart-form.ts. MAX_CHARTS is imported. useEffect, useRef, useState are imported.

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-figure") and describe("charts-section"); packages/web/src/charts.test.tsx: describe("ChartsSection").

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine. No inline styles (no style attribute). Render names and titles only as React children or attribute values, never HTML.
