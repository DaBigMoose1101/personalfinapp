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
 *   value, below for a negative one. Then, when all values are negative, the highest's label
 *   can still be close to the lowest's (both far from zero): if the highest value is negative,
 *   differs from the lowest, and its label's y is less than LABEL_GAP from the lowest's, the
 *   highest's label goes to (the lowest's y - LABEL_GAP). The lowest's label never moves for
 *   this;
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
      {sortedValues.map((value) => {
        const y = PLOT.top + scale.y(value);
        const adjustedY =
          value !== 0 && Math.abs(y - zeroY) < LABEL_GAP
            ? value > 0
              ? zeroY - LABEL_GAP
              : zeroY + LABEL_GAP
            : y;
        return (
          <text
            key={value}
            className="value-label"
            x={PLOT.left - 6}
            textAnchor="end"
            y={adjustedY}
          >
            {formatCents(value)}
          </text>
        );
      })}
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
charts.test.tsx > keeps value labels apart and inside the drawing: all negative and close together / over three close months / a cent apart: FAIL (expected 4 (and similar) to be greater than or equal to 14)
```

## Diagnosis

Each non-zero label is only kept apart from the zero line. With all values negative, the highest and lowest labels can both be near the bottom and print over each other. The doc comment now states the extra rule.

## Fix

1. Keep the zero-line rule as it is.
2. Compute the lowest's y once (PLOT.top + scale.y(lowest)).
3. When placing the highest value's label: if highest < 0 and highest !== lowest and Math.abs(y - lowestY) < LABEL_GAP, use lowestY - LABEL_GAP.
4. Change nothing else.

## Context

PLOT, LABEL_GAP, chartScale, formatCents are in the target file.

## Tests

packages/web/src/charts.test.tsx, describe "Chart".

## Constraints

Strict TypeScript with noUncheckedIndexedAccess. No `any`, `!` is allowed only where the index is known to be in range. No new imports or module-level functions. Keep signatures and doc comments.
