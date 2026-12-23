# patch chart.round-1

target: packages/web/src/Chart.tsx
markers: chart

## Turn 1 (tool_calls)

### Thinking

Let me understand the problem:

1. The current `Chart` component draws value labels at their exact y positions
2. The issue is that when a value is close to zero, the label overlaps with the "$0.00" label
3. The fix instructions say:
   - For each value label, check if value !== 0 and Math.abs(y - zeroY) < LABEL_GAP
   - If so, move the label to zeroY - LABEL_GAP for positive values or zeroY + LABEL_GAP for negative values
   - Keep everything else the same

Let me first read the target file to see the current implementation and understand the constants.

### Tool read_file

```
{"path":"packages/web/src/Chart.tsx"}
```

→

```
    1  // A bar or line chart by month, as plain SVG. No inline styles: the CSP blocks them.
    2  import type { ChartPoint } from "@finapp/shared/charts";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { ChartSpec } from "@finapp/shared/schemas";
    5  import type { ReactElement } from "react";
    6  
    7  /** The drawing's size in SVG units, and the plot area inside it. Value labels go left of it. */
    8  export const WIDTH = 640;
    9  export const HEIGHT = 260;
   10  /** The margins hold value labels up to "-$100,000,000.00" and ones moved off the zero line. */
   11  export const PLOT = { left: 130, top: 24, width: 500, height: 200 };
   12  /** The least distance between the baselines of two value labels. */
   13  export const LABEL_GAP = 14;
   14  /** Legend and table names for each value. */
   15  export const SERIES_NAMES = { in: "Money in", out: "Money out", net: "Net" } as const;
   16  
   17  export type ChartScale = { min: number; max: number; y: (cents: number) => number };
   18  
   19  type SeriesProps = { show: ChartSpec["show"]; points: ChartPoint[]; scale: ChartScale };
   20  
   21  // FACTORY:BEGIN chart-scale
   22  /**
   23   * The vertical scale for `values` in a plot `height` units tall, top at 0. min is the smallest
   24   * of 0 and the values, max the largest, so 0 is always included. y(cents) is
   25   * (max - cents) / (max - min) * height: larger values are higher up. When every value is 0 (or
   26   * there are none), y returns `height` for any argument, never NaN.
   27   */
   28  export function chartScale(values: number[], height: number): ChartScale {
   29    let min = 0;
   30    let max = 0;
   31    for (const v of values) {
   32      if (v < min) min = v;
   33      if (v > max) max = v;
   34    }
   35    if (max === min) {
   36      return { min, max, y: () => height };
   37    }
   38    return {
   39      min,
   40      max,
   41      y: (cents: number) => (max - cents) / (max - min) * height,
   42    };
   43  }
   44  // FACTORY:END chart-scale
   45  
   46  // FACTORY:BEGIN chart-month-label
   47  /** "2026-01" gives "Jan 2026" (en-US, short month), computed in UTC. */
   48  export function shortMonth(month: string): string {
   49    const [year, mo] = month.split("-");
   50    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   51    return d.toLocaleDateString("en-US", {
   52      timeZone: "UTC",
   53      month: "short",
   54      year: "numeric",
   55    });
   56  }
   57  // FACTORY:END chart-month-label
   58  
   59  // FACTORY:BEGIN chart-bars
   60  /**
   61   * The bars, as a fragment of <rect> elements: for each point, one per entry of `show`, side by
   62   * side in `show` order. The x axis is split into points.length equal slots of the plot area
   63   * (PLOT.left onward, PLOT.width wide); the bars of one point take the middle 80% of its slot,
   64   * each the same width. A bar runs between the zero line (PLOT.top + scale.y(0)) and its value
   65   * (PLOT.top + scale.y(cents)): y is the smaller of the two, height their distance, so negative
   66   * values go below zero. A zero value is a rect of height 0. className is `series-<value>`, such
   67   * as "series-out". `cents` of a point is in `show` order. Unique keys.
   68   */
   69  export function ChartBars({ show, points, scale }: SeriesProps): ReactElement {
   70    const slots = points.length;
   71    const slotWidth = PLOT.width / slots;
   72    const barGroupWidth = slotWidth * 0.8;
   73    const barWidth = barGroupWidth / show.length;
   74    const zeroY = PLOT.top + scale.y(0);
   75  
   76    return (
   77      <>
   78        {points.map((point, i) =>
   79          show.map((value, s) => {
   80            const cents = point.cents[s] ?? 0;
   81            const valueY = PLOT.top + scale.y(cents);
   82            const barX = PLOT.left + i * slotWidth + slotWidth * 0.1 + s * barWidth;
   83           
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the issue. The current code draws value labels at their exact y positions:
```tsx
y={PLOT.top + scale.y(value)}
```

The fix instructions say:
1. For each value label, compute y = PLOT.top + scale.y(value)
2. If value !== 0 and Math.abs(y - zeroY) < LABEL_GAP, use zeroY - LABEL_GAP for a positive value and zeroY + LABEL_GAP for a negative one
3. Change nothing else

So I need to modify the value labels section to check if the label is too close to the zero line and adjust its position accordingly.

Let me write the corrected function:

```tsx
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

Wait, let me re-read the fix instructions more carefully:

"2. If value !== 0 and Math.abs(y - zeroY) < LABEL_GAP, use zeroY - LABEL_GAP for a positive value and zeroY + LABEL_GAP for a negative one."

This is clear. For positive values (value > 0), we move above the zero line (zeroY - LABEL_GAP). For negative values (value < 0), we move below the zero line (zeroY + LABEL_GAP).

My implementation looks correct. Let me write it.

### Tool write_function

```
{"marker":"chart","code":"/**\n * <svg className=\"chart\" role=\"img\" aria-label={title} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>.\n * The scale is chartScale(every cents value of every point, PLOT.height). Inside, in order:\n * - <line className=\"zero\"> across the plot area at PLOT.top + scale.y(0);\n * - <ChartBars> when type is \"bar\", else <ChartLines>;\n * - value labels, <text className=\"value-label\" x={PLOT.left - 6} textAnchor=\"end\"> at\n *   y = PLOT.top + scale.y(value), with the text formatCents(value), for each distinct value\n *   of: the highest of all values, 0, and the lowest if it is negative. So they never overlap,\n *   the label for 0 stays on the zero line, and a non-zero label whose y would be less than\n *   LABEL_GAP from the zero line's goes exactly LABEL_GAP from it instead: above for a positive\n *   value, below for a negative one;\n * - month labels, <text className=\"month-label\" textAnchor=\"middle\"> below the plot (y =\n *   HEIGHT - 8) at the middle of the slot, with shortMonth(point.name ?? \"\"), for every point\n *   whose index i has i % Math.ceil(points.length / 6) === 0.\n * No style attribute, and no NaN for all-zero data. `points` is not empty.\n */\nexport function Chart({\n  title,\n  type,\n  show,\n  points,\n}: {\n  title: string;\n  type: ChartSpec[\"type\"];\n  show: ChartSpec[\"show\"];\n  points: ChartPoint[];\n}): ReactElement {\n  const allValues: number[] = [];\n  for (const point of points) {\n    for (const c of point.cents) {\n      allValues.push(c);\n    }\n  }\n  const scale = chartScale(allValues, PLOT.height);\n  const zeroY = PLOT.top + scale.y(0);\n\n  const maxVal = Math.max(...allValues);\n  const minVal = Math.min(...allValues);\n  const distinctValues = new Set<number>();\n  distinctValues.add(maxVal);\n  distinctValues.add(0);\n  if (minVal < 0) distinctValues.add(minVal);\n  const sortedValues = [...distinctValues].sort((a, b) => b - a);\n\n  const labelStep = Math.ceil(points.length / 6);\n\n  return (\n    <svg className=\"chart\" role=\"img\" aria-label={title} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>\n      <line className=\"zero\" x1={PLOT.left} y1={zeroY} x2={PLOT.left + PLOT.width} y2={zeroY} />\n      {type === \"bar\" ? (\n        <ChartBars show={show} points={points} scale={scale} />\n      ) : (\n        <ChartLines show={show} points={points} scale={scale} />\n      )}\n      {sortedValues.map((value) => {\n        const y = PLOT.top + scale.y(value);\n        const adjustedY =\n          value !== 0 && Math.abs(y - zeroY) < LABEL_GAP\n            ? value > 0\n              ? zeroY - LABEL_GAP\n              : zeroY + LABEL_GAP\n            : y;\n        return (\n          <text\n            key={value}\n            className=\"value-label\"\n            x={PLOT.left - 6}\n            textAnchor=\"end\"\n            y={adjustedY}\n          >\n            {formatCents(value)}\n          </text>\n        );\n      })}\n      {points.map((point, i) =>\n        i % labelStep === 0 ? (\n          <text\n            key={i}\n            className=\"month-label\"\n            textAnchor=\"middle\"\n            x={PLOT.left + (i + 0.5) * PLOT.width / points.length}\n            y={HEIGHT - 8}\n          >\n            {shortMonth(point.name ?? \"\")}\n          </text>\n        ) : null\n      )}\n    </svg>\n  );\n}"}
```

→

```
OK: wrote 90 lines between the chart markers; all functions written
```

## Stopped: every marker written
