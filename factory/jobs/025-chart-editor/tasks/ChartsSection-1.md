target: packages/web/src/ChartsSection.tsx
markers: chart-body, chart-remove

## Functions
```ts
// FACTORY:BEGIN chart-body
/**
 * A chart's drawing and numbers, shared by saved charts and the preview, as a fragment:
 * if data.points is empty: <p>Nothing to show for this period.</p>
 * else, for spec.groupBy "month":
 *   <div className="table-scroll" tabIndex={0}><Chart title type show points /></div>,
 *   if spec.show has more than one value, <ul className="legend"> with one
 *     <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order,
 *   <ChartNumbers spec data />
 * else <GroupTable spec data />
 * (ChartNumbers and GroupTable take OverviewChart props; an id of "" is fine.)
 */
export function ChartBody({ spec, data }: { spec: ChartSpec; data: ChartData }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-body
// FACTORY:BEGIN chart-remove
/**
 * The Remove button of one chart and its confirmation. At first:
 * <button type="button" aria-label={`Remove chart ${title}`}>Remove</button>. A click (also while
 * saving) sends nothing: it shows, in place of the button,
 * <div className="bank-confirm" role="group" aria-label={`Remove chart ${title}?`}> with
 * <p>This deletes the chart. Your transactions stay.</p>, then <div className="bank-actions">
 * holding exactly <button type="button">Remove chart</button> (while `saving` it has
 * aria-disabled="true", never disabled, and a click does nothing and leaves the confirmation
 * open; otherwise it calls onRemove() once and closes the confirmation) and
 * <button type="button">Keep it</button> (closes it). No window.confirm.
 * Focus: opening focuses "Keep it"; "Keep it" returns focus to "Remove". Nothing takes focus on
 * first render. After "Remove chart", this component moves no focus (onRemove does).
 */
export function ChartRemove({
  title,
  saving,
  onRemove,
}: {
  title: string;
  saving: boolean;
  onRemove: () => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chart-remove
```

## Context
ChartNumbers, GroupTable and chartNote are above in the same file; Chart and SERIES_NAMES come from ./Chart.tsx. For the confirmation and its focus handling, follow InboxRow in packages/web/src/EmailSection.tsx (around lines 40-130). useEffect, useRef, useState are imported.

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-body") and describe("chart-remove").

## Constraints
Replace only the stub bodies. No new exports or module-level functions, no new imports beyond what the file already imports, no new dependencies. Inner helpers inside a body are fine. No inline styles (no style attribute). Render names and titles only as React children or attribute values, never HTML.
