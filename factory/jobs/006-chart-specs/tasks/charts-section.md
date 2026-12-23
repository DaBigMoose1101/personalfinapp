target: packages/web/src/ChartsSection.tsx
markers: chart-note, chart-numbers, group-table, chart-figure, charts-section

## Functions

### chart-note

```ts
/**
 * The line under a chart's title: these parts joined with ", ", leaving out the ones that don't
 * apply:
 * - data.months: "<formatMonth(from)> to <formatMonth(to)>", or just "<formatMonth(from)>" when
 *   from equals to; nothing when data.months is null;
 * - spec.category: "Category: <categoryLabel(category)>";
 * - spec.merchant: "Merchant: <merchant>".
 */
export function chartNote({ spec, data }: OverviewChart): string {
  throw new Error("not implemented");
}
```

### chart-numbers

```ts
/**
 * A month chart's numbers:
 * <details><summary>Show the numbers</summary>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label={`Numbers for ${spec.title}`}>
 *       <thead>: <th scope="col">Month</th>, then <th scope="col" className="amount"> with
 *       SERIES_NAMES[value] for each of spec.show
 *       <tbody>: one row per data.points, in order: <th scope="row">{formatMonth(point.name ?? "")}
 *       </th>, then <td className="amount">{formatCents(cents)}</td> per value.
 */
export function ChartNumbers({ spec, data }: OverviewChart): ReactElement {
  throw new Error("not implemented");
}
```

### group-table

```ts
/**
 * A category or merchant chart:
 * <div className="table-scroll" tabIndex={0}><table aria-label={spec.title}>
 *   <thead> <th scope="col">Category</th> or Merchant (by spec.groupBy),
 *     <th scope="col">Size</th>, <th scope="col" className="amount">Amount</th>
 *   <tbody> one row per data.points, then one for data.rest if it isn't null:
 *     <th scope="row"> the name: categoryLabel(name) for categories; for merchants the name,
 *       or "No merchant" for null; a null category is "Unlabeled"; the rest row is
 *       "All others (<rest.groups>)"
 *     <td><svg className="size-bar" aria-hidden="true" viewBox="0 0 100 8"
 *       preserveAspectRatio="none"><rect className={`series-${spec.show[0]}`} width={w}
 *       height={8} /></svg></td>, w = Math.abs(cents) / largest * 100, where largest is the
 *       largest Math.abs(cents) of all rows including rest, and w is 0 when largest is 0
 *     <td className="amount">{formatCents(cents)}</td>
 * A point's cents is point.cents[0]. Names are bank text: render only as React text. No style
 * attribute. Unique keys, also for a merchant named like the rest row or "No merchant".
 */
export function GroupTable({ spec, data }: OverviewChart): ReactElement {
  throw new Error("not implemented");
}
```

### chart-figure

```ts
/**
 * <figure className="chart-card">
 *   <figcaption><strong>{spec.title}</strong>
 *     <p className="note">{chartNote(chart)}</p>   (left out when the note is "")
 *   </figcaption>
 *   then, if data.points is empty: <p>Nothing to show for this period.</p>
 *   else, for spec.groupBy "month":
 *     <div className="table-scroll" tabIndex={0}><Chart title type show points /></div>
 *     if spec.show has more than one value, <ul className="legend"> with one
 *       <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order
 *     <ChartNumbers {...chart} />
 *   else <GroupTable {...chart} />
 *   <button type="button" aria-label={`Remove chart ${spec.title}`}>Remove</button>
 * The button calls onChange("/api/charts/remove", { chartId: chart.id }). While `saving` it has
 * aria-disabled="true" (never the disabled attribute) and clicks do nothing.
 */
export function ChartFigure({
  chart,
  saving,
  onChange,
}: {
  chart: OverviewChart;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
```

### charts-section

```ts
/**
 * <section aria-labelledby="charts-heading"> <h2 id="charts-heading">Charts</h2>, then with no
 * charts <p className="note">No charts yet. Ask your agent for one, such as "chart my dining
 * spending by month".</p> (straight double quotes, one string), else one
 * <ChartFigure key={chart.id}> per chart, in order.
 */
export function ChartsSection({ charts, saving, onChange }: Props): ReactElement {
  throw new Error("not implemented");
}
```

## Context

The imports are at the top of the target file. `OverviewChart` = { id: string; spec: ChartSpec; data: ChartData }. ChartSpec: title, type, show: ("in"|"out"|"net")[], groupBy: "month"|"category"|"merchant", months, category?, merchant?. ChartData: { months: { from; to } | null; points: { name: string | null; cents: number[] }[]; rest: { groups: number; cents: number } | null }. `Chart` takes { title, type, show, points }. `SERIES_NAMES` = { in: "Money in", out: "Money out", net: "Net" }. `categoryLabel(category | null)` and `formatMonth("2026-01") = "January 2026"` are in format.ts. `Change` = (path: string, body: unknown) => void. For the button style see packages/web/src/RulesSection.tsx.

## Tests

packages/web/src/charts.test.tsx, describe "ChartsSection" (read it).

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.
- No style attributes. Render names and titles only as React text.
