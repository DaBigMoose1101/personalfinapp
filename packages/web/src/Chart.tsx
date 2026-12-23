// A bar or line chart by month, as plain SVG. No inline styles: the CSP blocks them.
import type { ChartPoint } from "@finapp/shared/charts";
import { formatCents } from "@finapp/shared/money";
import type { ChartSpec } from "@finapp/shared/schemas";
import type { ReactElement } from "react";

/** The drawing's size in SVG units, and the plot area inside it. Value labels go left of it. */
export const WIDTH = 640;
export const HEIGHT = 240;
export const PLOT = { left: 90, top: 10, width: 540, height: 200 };
/** Legend and table names for each value. */
export const SERIES_NAMES = { in: "Money in", out: "Money out", net: "Net" } as const;

export type ChartScale = { min: number; max: number; y: (cents: number) => number };

type SeriesProps = { show: ChartSpec["show"]; points: ChartPoint[]; scale: ChartScale };

// FACTORY:BEGIN chart-scale
/**
 * The vertical scale for `values` in a plot `height` units tall, top at 0. min is the smallest
 * of 0 and the values, max the largest, so 0 is always included. y(cents) is
 * (max - cents) / (max - min) * height: larger values are higher up. When every value is 0 (or
 * there are none), y returns `height` for any argument, never NaN.
 */
export function chartScale(values: number[], height: number): ChartScale {
  throw new Error("not implemented");
}
// FACTORY:END chart-scale

// FACTORY:BEGIN chart-month-label
/** "2026-01" gives "Jan 2026" (en-US, short month), computed in UTC. */
export function shortMonth(month: string): string {
  throw new Error("not implemented");
}
// FACTORY:END chart-month-label

// FACTORY:BEGIN chart-bars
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
// FACTORY:END chart-bars

// FACTORY:BEGIN chart-lines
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
// FACTORY:END chart-lines

// FACTORY:BEGIN chart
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
// FACTORY:END chart
