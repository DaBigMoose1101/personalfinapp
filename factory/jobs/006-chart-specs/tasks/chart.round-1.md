target: packages/web/src/Chart.tsx
markers: chart

## Current code

### chart

```ts
/**
 * <svg className="chart" role="img" aria-label={title} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>.
 * The scale is chartScale(every cents value of every point, PLOT.height). Inside, in order:
 * - <line className="zero"> across the plot area at PLOT.top + scale.y(0);
 * - <ChartBars> when type is "bar", else <ChartLines>;
 * - value labels, <text className="value-label" x={PLOT.left - 6} textAnchor="end"> at
 *   y = PLOT.top + scale.y(value), with the text formatCents(value), for each distinct value
 *   of: the highest of all values, 0, and the lowest if it is negative. So they never overlap,
 *   the label for 0 stays on the zero line, and a non-zero label whose y would be less than
 *   LABEL_GAP from the zero line's goes exactly LABEL_GAP from it instead: above for a positive
 *   value, below for a negative one;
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
  const allValues: number[] = [];
  for (const point of points) {
    for (const c of point.cents) {
      allValues.push(c);
    }
  }
  const scale = chartScale(allValues, PLOT.height);
  const zeroY = PLOT.top + scale.y(0);

  const maxVal = Math.max(...allValues);
  const minVal = Math.min(...allValues);
  const distinctValues = new Set<number>();
  distinctValues.add(maxVal);
  distinctValues.add(0);
  if (minVal < 0) distinctValues.add(minVal);
  const sortedValues = [...distinctValues].sort((a, b) => b - a);

  const labelStep = Math.ceil(points.length / 6);

  return (
    <svg className="chart" role="img" aria-label={title} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
      <line className="zero" x1={PLOT.left} y1={zeroY} x2={PLOT.left + PLOT.width} y2={zeroY} />
      {type === "bar" ? (
        <ChartBars show={show} points={points} scale={scale} />
      ) : (
        <ChartLines show={show} points={points} scale={scale} />
      )}
      {sortedValues.map((value) => (
        <text
          key={value}
          className="value-label"
          x={PLOT.left - 6}
          textAnchor="end"
          y={PLOT.top + scale.y(value)}
        >
          {formatCents(value)}
        </text>
      ))}
      {points.map((point, i) =>
        i % labelStep === 0 ? (
          <text
            key={i}
            className="month-label"
            textAnchor="middle"
            x={PLOT.left + (i + 0.5) * PLOT.width / points.length}
            y={HEIGHT - 8}
          >
            {shortMonth(point.name ?? "")}
          </text>
        ) : null
      )}
    </svg>
  );
}
```

## Output

```
charts.test.tsx > keeps value labels apart and inside the drawing: expected 6 (and similar) to be greater than or equal to 14
```

## Diagnosis

Value labels are drawn at their exact y, so one close to zero is printed over the "$0.00" label. The doc comment now says how to move it. PLOT and HEIGHT have changed and LABEL_GAP = 14 is a new constant in the target file.

## Fix

1. Let zeroY = PLOT.top + scale.y(0). For each value label, y = PLOT.top + scale.y(value).
2. If value !== 0 and Math.abs(y - zeroY) < LABEL_GAP, use zeroY - LABEL_GAP for a positive value and zeroY + LABEL_GAP for a negative one.
3. Change nothing else.

## Context

`chartScale`, `shortMonth`, `ChartBars`, `ChartLines`, `formatCents`, PLOT, WIDTH, HEIGHT, LABEL_GAP are in the target file.

## Tests

packages/web/src/charts.test.tsx, describe "Chart".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
