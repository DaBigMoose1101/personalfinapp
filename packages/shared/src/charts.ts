// The numbers behind a chart. Pure functions; only types from schemas.ts, so no zod.
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import { cleanMerchant } from "./labels.ts";
import type { DataSet } from "./reports.ts";
import type { ChartSpec, Transaction } from "./schemas.ts";

/** The most charts that can be saved. */
export const MAX_CHARTS = 20;
/** The most categories or merchants one chart lists; the others are summed into `rest`. */
export const MAX_CHART_GROUPS = 10;

export type ChartPoint = { name: string | null; cents: number[] };
export type ChartData = {
  /** The months covered, YYYY-MM; null when there are no transactions. */
  months: { from: string; to: string } | null;
  points: ChartPoint[];
  /** The groups left out of `points`, or null. */
  rest: { groups: number; cents: number } | null;
};

// FACTORY:BEGIN chart-used-transactions
/**
 * The transactions a chart counts, in data.transactions order: those whose month
 * (date.slice(0, 7)) is from `from` to `to`, both included (plain string comparison), and,
 * when spec.category is given, whose label (data.labels[id].category, looked up only with
 * Object.hasOwn) equals it, and, when spec.merchant is given, whose
 * cleanMerchant(merchant) equals it exactly. Changes none of its inputs.
 */
export function chartTransactions(data: DataSet, spec: ChartSpec, from: string, to: string): Transaction[] {
  throw new Error("not implemented");
}
// FACTORY:END chart-used-transactions

// FACTORY:BEGIN chart-shown-cents
/**
 * One value per entry of `show`, in its order: "in" is inCents, "out" is outCents, "net" is
 * inCents - outCents. No value is ever -0.
 */
export function shownCents(show: ChartSpec["show"], inCents: number, outCents: number): number[] {
  throw new Error("not implemented");
}
// FACTORY:END chart-shown-cents

// FACTORY:BEGIN chart-month-points
/**
 * One point per entry of `months` (YYYY-MM strings, already oldest first), in that order:
 * { name: the month, cents: shownCents(spec.show, inSum, outSum) }, where the sums are
 * flowOf(type of the transaction's account or undefined, amountCents, label category or null)
 * over the `used` transactions of that month. A month without any has zeros. Labels are
 * data.labels[id], looked up only with Object.hasOwn. No -0. Changes none of its inputs.
 */
export function monthPoints(data: DataSet, spec: ChartSpec, months: string[], used: Transaction[]): ChartPoint[] {
  throw new Error("not implemented");
}
// FACTORY:END chart-month-points

// FACTORY:BEGIN chart-group-points
/**
 * Groups `used` by category (spec.groupBy "category": the label's category, null when
 * unlabeled) or merchant ("merchant": cleanMerchant(merchant), which can be null). Each
 * transaction contributes shownCents(spec.show, ...flowOf(...))[0] (spec.show has one entry
 * here); a transaction contributing 0 is skipped, so a group made only of them does not
 * appear. A group whose contributions add up to 0 (a purchase and its refund) does appear.
 * Sorted by cents descending, then name ascending with plain < (not localeCompare), null last.
 * `points` are the first MAX_CHART_GROUPS as { name, cents: [sum] }; `rest` is
 * { groups: how many others, cents: their sum }, or null when there are no others. Group with
 * a Map (merchants such as "constructor" and "__proto__" are safe). No -0. Changes none of its
 * inputs.
 */
export function groupPoints(data: DataSet, spec: ChartSpec, used: Transaction[]): Pick<ChartData, "points" | "rest"> {
  throw new Error("not implemented");
}
// FACTORY:END chart-group-points

// FACTORY:BEGIN chart-data
/**
 * Everything a chart draws. `data.labels` are already the effective labels. The months are the
 * newest spec.months entries of monthlyCashFlow(data.accounts, data.transactions, data.labels)
 * over ALL the data, before any filter (it is newest first): from is the oldest of them, to the
 * newest. No transactions: { months: null, points: [], rest: null }. The transactions counted
 * are chartTransactions(data, spec, from, to). spec.groupBy "month": points are
 * monthPoints(data, spec, the months oldest first, used) and rest is null. Otherwise points and
 * rest come from groupPoints(data, spec, used). Changes none of its inputs.
 */
export function chartData(data: DataSet, spec: ChartSpec): ChartData {
  throw new Error("not implemented");
}
// FACTORY:END chart-data
