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
  const result: MetricSpec["groupBy"][] = ["none"];
  if (operation !== "average" && operation !== "change") {
    result.push("month");
  }
  if (of === "out") {
    result.push("category");
  }
  if (of === "in" || of === "out") {
    result.push("merchant");
  }
  return result;
}
// FACTORY:END allowed-groupings

// FACTORY:BEGIN format-metric-value
/**
 * A value as text. "cents": formatCents(value). "count": value.toLocaleString("en-US").
 * "percent": value.toFixed(1) followed by "%".
 */
export function formatMetricValue(unit: MetricResult["unit"], value: number): string {
  if (unit === "cents") return formatCents(value);
  if (unit === "count") return value.toLocaleString("en-US");
  return value.toFixed(1) + "%";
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
  const allCashFlow = monthlyCashFlow(data.accounts, data.transactions, data.labels);
  if (allCashFlow.length === 0) return null;

  // monthlyCashFlow returns newest first
  let months = allCashFlow.map(cf => cf.month);

  // If fullMonths, drop the earliest and newest which may be partial
  if (spec.fullMonths) {
    if (months.length <= 2) return null;
    months = months.slice(1, -1);
  }

  if (months.length === 0) return null;

  if (spec.operation === "change") {
    // Need exactly spec.months for current and spec.months for previous
    if (months.length < 2 * spec.months) return null;
    // months is newest first; take newest spec.months for current, next spec.months for previous
    const currentMonths = months.slice(0, spec.months);
    const previousMonths = months.slice(spec.months, spec.months * 2);
    return {
      months: [...currentMonths].reverse(),
      previous: [...previousMonths].reverse(),
    };
  }

  // Non-change: take the newest spec.months (or all if fewer)
  const selected = months.slice(0, spec.months);
  return {
    months: [...selected].reverse(),
    previous: [],
  };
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
  const monthsSet = new Set(months);
  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of data.accounts) {
    accountTypes.set(acc.id, acc.type);
  }

  const result: Contribution[] = [];

  for (const tx of data.transactions) {
    const month = tx.date.slice(0, 7);
    if (!monthsSet.has(month)) continue;

    // Check category filter
    const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
    const category = label?.category ?? null;
    if (spec.category !== undefined && category !== spec.category) continue;

    // Check merchant filter
    const merchant = cleanMerchant(tx.merchant);
    if (spec.merchant !== undefined && merchant !== spec.merchant) continue;

    // Compute cents from flowOf
    const accountType = accountTypes.get(tx.accountId);
    const flow = flowOf(accountType, tx.amountCents, category);

    let cents: number;
    if (spec.of === "in") {
      cents = flow.inCents;
    } else if (spec.of === "out") {
      cents = flow.outCents;
    } else {
      // "net"
      cents = flow.inCents - flow.outCents;
    }

    if (cents === 0) continue;

    result.push({ month, category, merchant, cents });
  }

  return result;
}
// FACTORY:END metric-contributions

// FACTORY:BEGIN ratio-divisor
/**
 * What a ratio divides by: the total inCents (ratioTo "in") or outCents (ratioTo "out") of
 * flowOf over ALL transactions whose month is in `months`; no filters apply. Labels only with
 * Object.hasOwn. No -0. Changes none of its inputs.
 */
export function ratioDivisor(data: DataSet, ratioTo: "in" | "out", months: string[]): number {
  const monthsSet = new Set(months);
  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of data.accounts) {
    accountTypes.set(acc.id, acc.type);
  }

  let total: number = 0;

  for (const tx of data.transactions) {
    const month = tx.date.slice(0, 7);
    if (!monthsSet.has(month)) continue;

    const accountType = accountTypes.get(tx.accountId);
    const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
    const category = label?.category ?? null;

    const flow = flowOf(accountType, tx.amountCents, category);

    if (ratioTo === "in") {
      total += flow.inCents;
    } else {
      total += flow.outCents;
    }
  }

  // No -0
  return total || 0;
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
  const total = cents.reduce((s, c) => s + c, 0);
  const prevTotal = previous.reduce((s, c) => s + c, 0);

  let value: number | null;
  let percent: number | null;

  switch (operation) {
    case "sum":
      value = total;
      percent = null;
      break;
    case "average":
      value = Math.round(total / monthCount);
      percent = null;
      break;
    case "count":
      value = cents.length;
      percent = null;
      break;
    case "ratio":
      if (divisor <= 0) {
        value = null;
        percent = null;
      } else {
        value = Math.round((total / divisor) * 1000) / 10;
        percent = null;
      }
      break;
    case "change":
      value = total - prevTotal;
      if (prevTotal <= 0) {
        percent = null;
      } else {
        percent = Math.round((value / prevTotal) * 1000) / 10;
      }
      break;
  }

  // Neither value nor percent is ever -0
  if (value === 0) value = 0;
  if (percent === 0) percent = 0;

  return { value, percent };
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
  const monthCents = new Map<string, number[]>();
  for (const m of months) {
    monthCents.set(m, []);
  }
  for (const c of used) {
    const arr = monthCents.get(c.month);
    if (arr) arr.push(c.cents);
  }

  return months.map((month) => {
    const cents = monthCents.get(month) ?? [];
    const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo!, [month]) : 0;
    return { name: month, ...metricValue(spec.operation, cents, [], 1, divisor) };
  });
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
  const key = spec.groupBy === "category" ? "category" : "merchant";

  const usedMap = new Map<string | null, number[]>();
  for (const c of used) {
    const name = c[key];
    const arr = usedMap.get(name) ?? [];
    arr.push(c.cents);
    usedMap.set(name, arr);
  }

  const prevMap = new Map<string | null, number[]>();
  for (const c of previous) {
    const name = c[key];
    const arr = prevMap.get(name) ?? [];
    arr.push(c.cents);
    prevMap.set(name, arr);
  }

  // Collect all group names
  const allNames = new Set<string | null>([...usedMap.keys(), ...prevMap.keys()]);

  // Build rows
  const rows: MetricRow[] = [];
  for (const name of allNames) {
    const cents = usedMap.get(name) ?? [];
    const prevCents = prevMap.get(name) ?? [];
    rows.push({ name, ...metricValue(spec.operation, cents, prevCents, monthCount, divisor) });
  }

  // Sort: by Math.abs(value) descending, then name ascending, null last
  rows.sort((a, b) => {
    const aVal = a.value ?? 0;
    const bVal = b.value ?? 0;
    const aAbs = Math.abs(aVal);
    const bAbs = Math.abs(bVal);
    if (aAbs !== bAbs) return bAbs - aAbs;
    // name ascending, null last
    if (a.name === null && b.name === null) return 0;
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  // Split into rows and rest
  const topRows = rows.slice(0, MAX_METRIC_GROUPS);
  const otherRows = rows.slice(MAX_METRIC_GROUPS);

  let rest: MetricRest = null;
  if (otherRows.length > 0) {
    const otherCents = otherRows.flatMap((r) => {
      const idx = rows.indexOf(r);
      // We need the actual cents arrays, not computed values
      // Let me re-derive from the original data
      return [];
    });
    // Actually, I need to re-extract the cents for the rest groups
    const restNames = new Set(otherRows.map((r) => r.name));
    const restCents: number[] = [];
    const restPrevCents: number[] = [];
    for (const c of used) {
      if (restNames.has(c[key])) restCents.push(c.cents);
    }
    for (const c of previous) {
      if (restNames.has(c[key])) restPrevCents.push(c.cents);
    }
    rest = {
      groups: otherRows.length,
      ...metricValue(spec.operation, restCents, restPrevCents, monthCount, divisor),
    };
  }

  return { rows: topRows, rest };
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
  const unit: MetricResult["unit"] =
    spec.operation === "count" ? "count" : spec.operation === "ratio" ? "percent" : "cents";

  const period = metricPeriod(data, spec);
  if (!period) {
    return { unit, months: null, previousMonths: null, rows: [], rest: null };
  }

  const months = { from: period.months[0]!, to: period.months[period.months.length - 1]! };
  const previousMonths =
    spec.operation === "change"
      ? { from: period.previous[0]!, to: period.previous[period.previous.length - 1]! }
      : null;

  const used = metricContributions(data, spec, period.months);
  const previousUsed =
    spec.operation === "change" ? metricContributions(data, spec, period.previous) : [];

  const divisor = spec.operation === "ratio" ? ratioDivisor(data, spec.ratioTo!, period.months) : 0;

  if (spec.groupBy === "none") {
    const allCents = used.map((c) => c.cents);
    const allPrevCents = previousUsed.map((c) => c.cents);
    return {
      unit,
      months,
      previousMonths,
      rows: [{ name: null, ...metricValue(spec.operation, allCents, allPrevCents, period.months.length, divisor) }],
      rest: null,
    };
  }

  if (spec.groupBy === "month") {
    return {
      unit,
      months,
      previousMonths,
      rows: monthRows(data, spec, period.months, used),
      rest: null,
    };
  }

  // "category" or "merchant"
  const { rows, rest } = groupRows(spec, used, previousUsed, period.months.length, divisor);
  return {
    unit,
    months,
    previousMonths,
    rows,
    rest,
  };
}
// FACTORY:END metric-result
