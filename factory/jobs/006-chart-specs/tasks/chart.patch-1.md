target: packages/web/src/Chart.tsx
markers: chart-bars, chart-lines

## Current code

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
  const slots = points.length;
  const slotWidth = PLOT.width / slots;
  const barGroupWidth = slotWidth * 0.8;
  const barWidth = barGroupWidth / show.length;
  const zeroY = PLOT.top + scale.y(0);

  return (
    <>
      {points.map((point, i) =>
        show.map((value) => {
          const cents = point.cents[show.indexOf(value)];
          const valueY = PLOT.top + scale.y(cents);
          const barX = PLOT.left + i * slotWidth + barGroupWidth * 0.1 + show.indexOf(value) * barWidth;
          const barY = Math.min(zeroY, valueY);
          const barHeight = Math.abs(zeroY - valueY);
          return (
            <rect
              key={`${i}-${value}`}
              x={barX}
              y={barY}
              width={barWidth}
              height={barHeight}
              className={`series-${value}`}
            />
          );
        })
      )}
    </>
  );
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
  return (
    <>
      {show.map((value) => {
        const idx = show.indexOf(value);
        const pts = points.map((point, i) => {
          const x = PLOT.left + (i + 0.5) * PLOT.width / points.length;
          const y = PLOT.top + scale.y(point.cents[idx]);
          return `${x},${y}`;
        });
        const isNet = value === "net";
        return (
          <g key={value} className={`series-${value}`}>
            <polyline
              className="line"
              points={pts.join(" ")}
              strokeDasharray={isNet ? "5,5" : undefined}
            />
            {points.map((point, i) => {
              const x = PLOT.left + (i + 0.5) * PLOT.width / points.length;
              const y = PLOT.top + scale.y(point.cents[idx]);
              return <circle key={i} cx={x} cy={y} r={3} />;
            })}
          </g>
        );
      })}
    </>
  );
}
```

## Output

```
Chart.tsx: TS2345: Argument of type 'number | undefined' is not assignable to parameter of type 'number'. (scale.y(cents), scale.y(point.cents[idx]))
Chart > draws bars from the zero line: expected 111.6 to be close to 117 (x of the first bar)
```

## Diagnosis

Array elements may be undefined to the type checker. The bar offset is 10% of the bar group, but the group must be the middle 80% of the slot, so the offset is 10% of the slot.

## Fix

1. In ChartBars use `show.map((value, s) => ...)`, `const cents = point.cents[s] ?? 0;` and x = PLOT.left + i * slotWidth + slotWidth * 0.1 + s * barWidth.
2. In ChartLines use `show.map((value, idx) => ...)` and `point.cents[idx] ?? 0`; compute each point's x and y once and reuse them for the polyline and circles; remove the strokeDasharray prop (the stylesheet dashes net lines).

## Context

PLOT, ChartScale and SeriesProps are at the top of the target file.

## Tests

packages/web/src/charts.test.tsx, describe "Chart".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
