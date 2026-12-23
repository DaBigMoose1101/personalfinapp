target: packages/web/src/Chart.tsx
markers: chart-scale, chart-month-label, chart-bars, chart-lines, chart

## Functions

### chart-scale

```ts
/**
 * The vertical scale for `values` in a plot `height` units tall, top at 0. min is the smallest
 * of 0 and the values, max the largest, so 0 is always included. y(cents) is
 * (max - cents) / (max - min) * height: larger values are higher up. When every value is 0 (or
 * there are none), y returns `height` for any argument, never NaN.
 */
export function chartScale(values: number[], height: number): ChartScale {
  throw new Error("not implemented");
}
```

### chart-month-label

```ts
/** "2026-01" gives "Jan 2026" (en-US, short month), computed in UTC. */
export function shortMonth(month: string): string {
  throw new Error("not implemented");
}
```

### chart-bars

```ts
/**
 * The bars, as a fragment of <rect> elements: for each point, one per entry of `show`, side by
 * side in `show` order. The x axis is split into points.length equal slots of the plot area
 * (PLOT.left onward, PLOT.width wide); the bars of one point take the middle 80% of its slot,
 * each the same width. A bar runs between the zero line (PLOT.top + scale.y(0)) and its value
 * (PLOT.top + scale.y(cents)): y is the smaller of the two, height their distance, so negative
 * values go below zero. A zero value is a rect of height 0. className is `series-<value>`, such
 * as "series-out". `cents` of a point is in `show` order. Unique keys.
 */
export function ChartBars({ show, points, scale }: SeriesProps): ReactElement {
  throw new Error("not implemented");
}
```

### chart-lines

```ts
/**
 * The lines, one <g className="series-<value>"> per entry of `show`, each holding a
 * <polyline className="line" points="x,y x,y ..."> through every point and a
 * <circle r={3}> dot at every point, so a single month is visible. x is the middle of the
 * point's slot (as in ChartBars: PLOT.left + (i + 0.5) * PLOT.width / points.length), y is
 * PLOT.top + scale.y(cents). The styles make net lines dashed.
 */
export function ChartLines({ show, points, scale }: SeriesProps): ReactElement {
  throw new Error("not implemented");
}
```

### chart

```ts
/**
 * <svg className="chart" role="img" aria-label={title} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>.
 * The scale is chartScale(every cents value of every point, PLOT.height). Inside, in order:
 * - <line className="zero"> across the plot area at PLOT.top + scale.y(0);
 * - <ChartBars> when type is "bar", else <ChartLines>;
 * - value labels, <text className="value-label" x={PLOT.left - 6} textAnchor="end"> at
 *   y = PLOT.top + scale.y(value), with the text formatCents(value), for each distinct value
 *   of: the highest of all values, 0, and the lowest if it is negative;
 * - month labels, <text className="month-label" textAnchor="middle"> below the plot (y =
 *   HEIGHT - 8) at the middle of the slot, with shortMonth(point.name ?? ""), for every point
 *   whose index i has i % Math.ceil(points.length / 6) === 0.
 * No style attribute, and no NaN for all-zero data. `points` is not empty.
 */
export function Chart({
  title,
  type,
  show,
  points,
}: {
  title: string;
  type: ChartSpec["type"];
  show: ChartSpec["show"];
  points: ChartPoint[];
}): ReactElement {
  throw new Error("not implemented");
}
```

## Context

The imports, constants (WIDTH, HEIGHT, PLOT) and types (ChartScale, SeriesProps) are at the top of the target file. `ChartPoint` = { name: string | null; cents: number[] }. `formatCents(cents)` gives "$1.00" / "-$2.00". For UTC month names see formatMonth in packages/web/src/format.ts.

## Tests

packages/web/src/charts.test.tsx, describe "chartScale" and "Chart" (read them).

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.
- No style attributes: the page's security policy blocks them. SVG attributes are fine. In JSX use className and textAnchor.
- chartScale must accept any length of values; do not rely on spreading huge arrays.
