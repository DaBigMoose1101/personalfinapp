// Custom metrics: what a definition computes. Pure functions; only types from schemas.ts, so no zod.
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import { cleanMerchant } from "./labels.ts";
import { formatCents } from "./money.ts";
import type { DataSet } from "./reports.ts";
import type { Account, Category, MetricSpec, Transaction } from "./schemas.ts";

/** The most metric names that can be saved or waiting. */
export const MAX_METRICS = 20;
/** The most categories or merchants one metric lists; the others are combined into `rest`. */
export const MAX_METRIC_GROUPS = 10;

export type MetricValue = { value: number | null; percent: number | null };
export type MetricRow = MetricValue & { name: string | null };
export type MetricRest = (MetricValue & { groups: number }) | null;
export type MetricResult = {
  unit: "cents" | "count" | "percent";
  /** YYYY-MM; null means not enough data. */
  months: { from: string; to: string } | null;
  /** Only for "change". */
  previousMonths: { from: string; to: string } | null;
  rows: MetricRow[];
  rest: MetricRest;
};

/** The months a metric covers, YYYY-MM, oldest first. `previous` is [] except for "change". */
export type MetricPeriod = { months: string[]; previous: string[] };
/** One matching transaction's non-zero contribution. */
export type Contribution = { month: string; category: Category | null; merchant: string | null; cents: number };

// FACTORY:BEGIN allowed-groupings
/**
 * The groupings a metric may use, in this order:
 * "none" always; "month" unless operation is "average" or "change"; "category" only if `of` is
 * "out"; "merchant" only if `of` is "in" or "out". Returns a new array.
 */
export function allowedGroupings(operation: MetricSpec["operation"], of: MetricSpec["of"]): MetricSpec["groupBy"][] {
  throw new Error("not implemented");
}
// FACTORY:END allowed-groupings

// FACTORY:BEGIN format-metric-value
/**
 * A value as text. "cents": formatCents(value). "count": value.toLocaleString("en-US").
 * "percent": value.toFixed(1) followed by "%".
 */
export function formatMetricValue(unit: MetricResult["unit"], value: number): string {
  throw new Error("not implemented");
}
// FACTORY:END format-metric-value

// FACTORY:BEGIN metric-period
/**
 * The months a metric covers. Start from the months of
 * monthlyCashFlow(data.accounts, data.transactions, data.labels) over ALL the data, before any
 * filter (it returns newest first, with no gaps). If spec.fullMonths, drop the earliest and the
 * newest, which may be partial. For operations other than "change": months = the newest
 * spec.months of what is left, or all of them if fewer; previous = []. For "change": months needs
 * exactly spec.months and previous is the spec.months just before them; fewer than 2 * spec.months
 * left is not enough data. Returns null when there is not enough data or no month is left. Both
 * arrays are oldest first. Changes none of its inputs.
 */
export function metricPeriod(data: DataSet, spec: MetricSpec): MetricPeriod | null {
  throw new Error("not implemented");
}
// FACTORY:END metric-period

// FACTORY:BEGIN metric-contributions
/**
 * The matching transactions of the given months, in data.transactions order. A transaction
 * counts if its month (date.slice(0, 7)) is in `months`, its label category (data.labels[id],
 * looked up only with Object.hasOwn) equals spec.category when that is given, and
 * cleanMerchant(merchant) equals spec.merchant when that is given. Its cents come from
 * flowOf(type of its account or undefined, amountCents, category or null): spec.of "in" is
 * inCents, "out" is outCents, "net" is inCents - outCents. A contribution of 0 is left out.
 * Each result is { month, category (label or null), merchant: cleanMerchant(merchant), cents }.
 * Changes none of its inputs.
 */
export function metricContributions(data: DataSet, spec: MetricSpec, months: string[]): Contribution[] {
  throw new Error("not implemented");
}
// FACTORY:END metric-contributions

// FACTORY:BEGIN ratio-divisor
/**
 * What a ratio divides by: the total inCents (ratioTo "in") or outCents (ratioTo "out") of
 * flowOf over ALL transactions whose month is in `months`; no filters apply. Labels only with
 * Object.hasOwn. No -0. Changes none of its inputs.
 */
export function ratioDivisor(data: DataSet, ratioTo: "in" | "out", months: string[]): number {
  throw new Error("not implemented");
}
// FACTORY:END ratio-divisor

// FACTORY:BEGIN metric-value
/**
 * One row's result from the contributions (cents) of the period (`cents`) and, for "change",
 * of the previous period (`previous`). percent is null except for "change".
 * - "sum": value = total of cents.
 * - "average": Math.round(total / monthCount).
 * - "count": cents.length.
 * - "ratio": Math.round((total / divisor) * 1000) / 10, or null if divisor is 0 or less.
 * - "change": value = total - previous total; percent = Math.round((value / previous total) * 1000) / 10,
 *   or null if the previous total is 0 or less.
 * Neither value nor percent is ever -0. Changes none of its inputs.
 */
export function metricValue(
  operation: MetricSpec["operation"],
  cents: number[],
  previous: number[],
  monthCount: number,
  divisor: number,
): MetricValue {
  throw new Error("not implemented");
}
// FACTORY:END metric-value

// FACTORY:BEGIN month-rows
/**
 * One row per month of `months` (already oldest first), in that order, zeros included:
 * { name: month, ...metricValue(spec.operation, that month's cents from `used`, [], 1, divisor) }.
 * For "ratio" the divisor is ratioDivisor(data, spec.ratioTo, [month]), that month's own;
 * otherwise pass 0. Only "sum", "count" and "ratio" reach here.
 */
export function monthRows(data: DataSet, spec: MetricSpec, months: string[], used: Contribution[]): MetricRow[] {
  throw new Error("not implemented");
}
// FACTORY:END month-rows

// FACTORY:BEGIN group-rows
/**
 * Rows by spec.groupBy "category" (Contribution.category) or "merchant" (Contribution.merchant);
 * a null name (unlabeled or no merchant) is a group of its own. One row per group with a
 * contribution in `used` or in `previous`:
 * { name, ...metricValue(spec.operation, the group's cents, its previous cents, monthCount, divisor) }.
 * Sorted by Math.abs(value) descending (null counts as 0), then name ascending with plain < (not
 * localeCompare), null name last. rows keeps the first MAX_METRIC_GROUPS. rest is null when there
 * are no others, else { groups: how many others, ...metricValue over the others' combined cents
 * and combined previous cents }. Group with a Map (names such as "constructor" and "__proto__" are
 * safe). Changes none of its inputs.
 */
export function groupRows(
  spec: MetricSpec,
  used: Contribution[],
  previous: Contribution[],
  monthCount: number,
  divisor: number,
): { rows: MetricRow[]; rest: MetricRest } {
  throw new Error("not implemented");
}
// FACTORY:END group-rows

// FACTORY:BEGIN metric-result
/**
 * Everything a metric shows. data.labels are already the effective labels.
 * unit: "count" for operation "count", "percent" for "ratio", else "cents".
 * period = metricPeriod(data, spec). null: { unit, months: null, previousMonths: null, rows: [], rest: null }.
 * months = { from: first of period.months, to: last }; previousMonths is the same of
 * period.previous for "change", else null.
 * used = metricContributions(data, spec, period.months); the previous ones likewise from
 * period.previous (an empty list gives []).
 * divisor = ratioDivisor(data, spec.ratioTo, period.months) for "ratio", else 0.
 * spec.groupBy "none": rows is one row { name: null, ...metricValue(spec.operation, used cents,
 * previous cents, period.months.length, divisor) }, even when nothing matches; rest null.
 * "month": rows = monthRows(data, spec, period.months, used); rest null.
 * "category" or "merchant": rows and rest from groupRows(spec, used, previousUsed,
 * period.months.length, divisor).
 * Changes none of its inputs.
 */
export function metricResult(data: DataSet, spec: MetricSpec): MetricResult {
  throw new Error("not implemented");
}
// FACTORY:END metric-result
