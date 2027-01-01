// A bar or line chart by month, as plain SVG. No inline styles: the CSP blocks them.
import type { ChartPoint } from "@finapp/shared/charts";
import { formatCents } from "@finapp/shared/money";
import type { ChartSpec } from "@finapp/shared/schemas";
import type { ReactElement } from "react";

/** The drawing's size in SVG units, and the plot area inside it. Value labels go left of it. */
export const WIDTH = 640;
export const HEIGHT = 260;
/** The margins hold value labels up to "-$100,000,000.00" and ones moved off the zero line. */
export const PLOT = { left: 130, top: 24, width: 500, height: 200 };
/** The least distance between the baselines of two value labels. */
export const LABEL_GAP = 14;
/** Legend and table names for each value. */
export const SERIES_NAMES = { in: "Money in", out: "Money out", net: "Net" } as const;
/** The name of each choice of values, by its showKey. */
export const SHOW_NAMES: Record<string, string> = {
  in: "Money in",
  out: "Money out",
  net: "Net",
  "in,out": "Money in and out",
  "in,net": "Money in and net",
  "out,net": "Money out and net",
  "in,out,net": "Money in, out and net",
};

export type ChartScale = { min: number; max: number; y: (cents: number) => number };

type SeriesProps = { show: ChartSpec["show"]; points: ChartPoint[]; scale: ChartScale };

/**
 * The vertical scale for `values` in a plot `height` units tall, top at 0. min is the smallest
 * of 0 and the values, max the largest, so 0 is always included. y(cents) is
 * (max - cents) / (max - min) * height: larger values are higher up. When every value is 0 (or
 * there are none), y returns `height` for any argument, never NaN.
 */
export function chartScale(values: number[], height: number): ChartScale {
  let min = 0;
  let max = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (max === min) {
    return { min, max, y: () => height };
  }
  return {
    min,
    max,
    y: (cents: number) => (max - cents) / (max - min) * height,
  };
}

/** "2026-01" gives "Jan 2026" (en-US, short month), computed in UTC. */
export function shortMonth(month: string): string {
  const [year, mo] = month.split("-");
  const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    year: "numeric",
  });
}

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
        show.map((value, s) => {
          const cents = point.cents[s] ?? 0;
          const valueY = PLOT.top + scale.y(cents);
          const barX = PLOT.left + i * slotWidth + slotWidth * 0.1 + s * barWidth;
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
      {show.map((value, idx) => {
        const pointCoords = points.map((point, i) => {
          const x = PLOT.left + (i + 0.5) * PLOT.width / points.length;
          const y = PLOT.top + scale.y(point.cents[idx] ?? 0);
          return { x, y };
        });
        const pts = pointCoords.map(({ x, y }) => `${x},${y}`);
        return (
          <g key={value} className={`series-${value}`}>
            <polyline
              className="line"
              points={pts.join(" ")}
            />
            {pointCoords.map(({ x, y }, i) => (
              <circle key={i} cx={x} cy={y} r={3} />
            ))}
          </g>
        );
      })}
    </>
  );
}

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
  const lowestY = PLOT.top + scale.y(minVal);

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
        let adjustedY = y;
        if (value !== 0 && Math.abs(y - zeroY) < LABEL_GAP) {
          adjustedY = value > 0 ? zeroY - LABEL_GAP : zeroY + LABEL_GAP;
        }
        if (
          value === maxVal &&
          maxVal < 0 &&
          maxVal !== minVal &&
          Math.abs(y - lowestY) < LABEL_GAP
        ) {
          adjustedY = lowestY - LABEL_GAP;
        }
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
