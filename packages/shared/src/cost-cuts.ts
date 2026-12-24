// Where the user could cut costs and about how much each cut would save a month, worked out from
// their labeled spending. Pure: nothing is stored, nothing reads the clock, and no input is
// changed. Money is integer cents and never -0. Only types from schemas, so the web bundle has no
// zod.
import { flowOf } from "./cash-flow.ts";
import { detectItems, type Cadence, type DetectedItem } from "./forecast.ts";
import { spentByCategory } from "./plans.ts";
import type { DataSet } from "./reports.ts";
import type { Category, Transaction } from "./schemas.ts";

export type CostCut = {
  kind: "subscription" | "category" | "fees";
  /** "subscriptions", the category compared, or "fees". */
  category: Category;
  /** The subscription's cleaned bank text; null for the other kinds. */
  name: string | null;
  /** A month now. */
  currentCents: number;
  /** A month after the cut; 0 for subscriptions and fees. */
  targetCents: number;
  /** Always currentCents - targetCents, always above 0. */
  savingCents: number;
  /** "YYYY-MM" that targetCents comes from; null except for "category". */
  lowestMonth: string | null;
};
export type CostCuts = {
  asOf: string | null;
  /** The full months compared, oldest first: 0, 2 or 3 of them. */
  months: string[];
  cuts: CostCut[];
  /** Sum of savingCents. */
  totalCents: number;
  /** Average unlabeled spending a month over `months`, at least 0. */
  unlabeledCents: number;
  assumptions: string[];
};

/** The only categories compared with their own lowest month. */
const COMPARED = ["dining", "shopping", "entertainment"] as const;
/** The smallest category saving shown. Subscriptions and fees have no minimum. */
const MIN_CATEGORY_SAVING = 500;
/** The newest full months compared, and the fewest that are enough. */
const MAX_MONTHS = 3;
const MIN_MONTHS = 2;
const ASSUMPTIONS: readonly string[] = [
  "Assumes you cancel each subscription listed. The app can't tell which ones you use.",
  "Compares dining, shopping and entertainment with your own lowest recent month, not with other people's spending.",
  "Assumes fees can be avoided completely.",
  "Doesn't look at groceries, bills, travel, interest or categories you created.",
  "Finds only subscriptions that repeat at least monthly, not yearly ones.",
];

// FACTORY:BEGIN monthly-amount
/**
 * What a recurring amount comes to in a month, in whole cents. `every` is its cadence:
 * "month" gives amountCents as is; "half-month" amountCents * 2; "two-weeks"
 * Math.round(amountCents * 26 / 12); "week" Math.round(amountCents * 52 / 12). amountCents is a
 * positive integer. Throws nothing.
 */
export function monthlyAmount(amountCents: number, every: Cadence): number {
  switch (every) {
    case "month":
      return amountCents;
    case "half-month":
      return amountCents * 2;
    case "two-weeks":
      return Math.round(amountCents * 26 / 12);
    case "week":
      return Math.round(amountCents * 52 / 12);
  }
}
// FACTORY:END monthly-amount

// FACTORY:BEGIN full-months
/**
 * The full calendar months to compare, as "YYYY-MM" strings, oldest first. They are every calendar
 * month strictly after the month of the earliest transaction date and strictly before the month of
 * `asOf` (a "YYYY-MM-DD" date, not before any transaction), months without transactions included,
 * across year ends ("2025-12" is followed by "2026-01"). Only the newest MAX_MONTHS are kept. If
 * fewer than MIN_MONTHS are left, or there are no transactions, the result is []. `transactions`
 * may be in any order and is not changed. Plain string or integer month arithmetic; no local time.
 */
export function fullMonths(transactions: Transaction[], asOf: string): string[] {
  if (transactions.length === 0) return [];

  // Find the earliest transaction month
  let earliestMonth = "";
  for (const tx of transactions) {
    const m = tx.date.slice(0, 7);
    if (earliestMonth === "" || m < earliestMonth) {
      earliestMonth = m;
    }
  }

  const asOfMonth = asOf.slice(0, 7);

  // Generate all months strictly after earliestMonth and strictly before asOfMonth
  const months: string[] = [];
  let year = Number(asOf.slice(0, 4));
  let month = Number(asOf.slice(5, 7));

  // Walk backwards from asOf-1
  while (true) {
    month--;
    if (month === 0) {
      month = 12;
      year--;
    }
    const current = `${year}-${String(month).padStart(2, "0")}`;
    if (current <= earliestMonth) break;
    months.unshift(current);
  }

  // Keep only the newest MAX_MONTHS
  if (months.length > MAX_MONTHS) {
    months.splice(0, months.length - MAX_MONTHS);
  }

  // Fewer than MIN_MONTHS means empty
  if (months.length < MIN_MONTHS) return [];

  return months;
}
// FACTORY:END full-months

// FACTORY:BEGIN subscription-cuts
/**
 * One cut per item of `items` (from detectItems) with direction "out" and category
 * "subscriptions", in the items' order; every other item is left out. Each cut is
 * { kind: "subscription", category: "subscriptions", name: item.name, currentCents:
 * monthlyAmount(item.amountCents, item.every), targetCents: 0, savingCents: the same as
 * currentCents, lowestMonth: null }, with exactly those keys. Changes none of its input.
 */
export function subscriptionCuts(items: DetectedItem[]): CostCut[] {
  const cuts: CostCut[] = [];
  for (const item of items) {
    if (item.direction !== "out" || item.category !== "subscriptions") continue;
    const currentCents = monthlyAmount(item.amountCents, item.every);
    cuts.push({
      kind: "subscription",
      category: "subscriptions",
      name: item.name,
      currentCents,
      targetCents: 0,
      savingCents: currentCents,
      lowestMonth: null,
    });
  }
  return cuts;
}
// FACTORY:END subscription-cuts

// FACTORY:BEGIN category-cuts
/**
 * The cuts for the COMPARED categories. `months` are "YYYY-MM" strings, oldest first (0, 2 or 3 of
 * them), and `sums[i]` is what was spent per category in months[i] (from spentByCategory); a
 * category absent from a map counts as 0. Empty `months` gives []. For each compared category:
 * current = Math.round(total over the months / months.length); target = the lowest month's sum,
 * and lowestMonth = that month, the NEWEST one on a tie. The category is left out if the lowest
 * sum is 0 or less, or current - target is below MIN_CATEGORY_SAVING (a saving of exactly
 * MIN_CATEGORY_SAVING is kept). Each cut is { kind: "category", category, name: null,
 * currentCents: current, targetCents: target, savingCents: current - target, lowestMonth }.
 * No other category is ever listed. Changes none of its inputs.
 */
export function categoryCuts(months: string[], sums: Map<string, number>[]): CostCut[] {
  if (months.length === 0) return [];

  const cuts: CostCut[] = [];
  for (const category of COMPARED) {
    // Compute current = average over all months
    let total = 0;
    for (const s of sums) {
      total += s.get(category) ?? 0;
    }
    const current = Math.round(total / months.length);

    // Find lowest month's sum (newest on a tie)
    let lowest = Infinity;
    let lowestMonth: string | null = null;
    for (let i = 0; i < months.length; i++) {
      const val = sums[i]!.get(category) ?? 0;
      if (val <= lowest) {
        lowest = val;
        lowestMonth = months[i]!;
      }
    }

    // Skip if lowest is 0 or less, or saving is below MIN_CATEGORY_SAVING
    if (lowest <= 0) continue;
    const saving = current - lowest;
    if (saving < MIN_CATEGORY_SAVING) continue;

    cuts.push({
      kind: "category",
      category,
      name: null,
      currentCents: current,
      targetCents: lowest,
      savingCents: saving,
      lowestMonth,
    });
  }

  return cuts;
}
// FACTORY:END category-cuts

// FACTORY:BEGIN fee-cuts
/**
 * At most one cut, for the category "fees". `sums` holds one map per compared month (from
 * spentByCategory); "fees" absent counts as 0. Empty `sums` gives []. average =
 * Math.round(total of "fees" / sums.length); if it is 0 or less, []. Otherwise
 * [{ kind: "fees", category: "fees", name: null, currentCents: average, targetCents: 0,
 * savingCents: average, lowestMonth: null }]. There is no minimum saving. Changes no input.
 */
export function feeCuts(sums: Map<string, number>[]): CostCut[] {
  if (sums.length === 0) return [];

  let total = 0;
  for (const s of sums) {
    total += s.get("fees") ?? 0;
  }
  const average = Math.round(total / sums.length);

  if (average <= 0) return [];

  return [{
    kind: "fees",
    category: "fees",
    name: null,
    currentCents: average,
    targetCents: 0,
    savingCents: average,
    lowestMonth: null,
  }];
}
// FACTORY:END fee-cuts

// FACTORY:BEGIN unlabeled-average
/**
 * Average unlabeled spending a month over `months` ("YYYY-MM"). Sums
 * flowOf(account type, amountCents, null).outCents over the transactions of data.transactions
 * whose month (first 7 characters of date) is in `months` and that have no label. A transaction
 * has a label only if Object.hasOwn(data.labels, tx.id), so an unlabeled id such as "constructor"
 * counts as unlabeled. The account type is that of the account whose id is tx.accountId, undefined
 * if none. Returns Math.round(sum / months.length); 0 if that is negative (refunds) or `months` is
 * empty. Never -0. Changes none of its input.
 */
export function unlabeledAverage(data: DataSet, months: string[]): number {
  if (months.length === 0) return 0;

  const monthSet = new Set(months);
  const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));

  let sum = 0;
  for (const tx of data.transactions) {
    // Check if month is in months
    if (!monthSet.has(tx.date.slice(0, 7))) continue;

    // Check if unlabeled
    if (Object.hasOwn(data.labels, tx.id)) continue;

    // Get account type
    const accountType = accountTypes.get(tx.accountId);

    // Sum outCents
    const flow = flowOf(accountType, tx.amountCents, null);
    sum += flow.outCents;
  }

  const avg = Math.round(sum / months.length);
  return avg < 0 ? 0 : avg;
}
// FACTORY:END unlabeled-average

// FACTORY:BEGIN sort-cuts
/**
 * A new array with the cuts sorted by savingCents descending, then kind, then category, then
 * (name ?? "") ascending. Strings are compared with plain < (never localeCompare). The input array
 * is not changed.
 */
export function sortCuts(cuts: CostCut[]): CostCut[] {
  return [...cuts].sort((a, b) => {
    // savingCents descending
    if (b.savingCents !== a.savingCents) return b.savingCents - a.savingCents;
    // kind ascending
    if (a.kind < b.kind) return -1;
    if (a.kind > b.kind) return 1;
    // category ascending
    if (a.category < b.category) return -1;
    if (a.category > b.category) return 1;
    // name ascending (null becomes "")
    const nameA = a.name ?? "";
    const nameB = b.name ?? "";
    if (nameA < nameB) return -1;
    if (nameA > nameB) return 1;
    return 0;
  });
}
// FACTORY:END sort-cuts

// FACTORY:BEGIN cost-cuts
/**
 * Every cut found in `data` (data.labels holds effective labels). The result has exactly the keys
 * of CostCuts.
 * - asOf: the newest transaction date (transactions may be in any order). No transactions:
 *   { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }.
 * - months: fullMonths(data.transactions, asOf).
 * - subscriptions (listed even when months is empty): the items of detectItems(data, asOf) with
 *   direction "out" and category "subscriptions", turned into cuts by subscriptionCuts.
 * - then, for categories and fees only, leave out every transaction whose id is in the `ids` of
 *   one of those subscription items (so nothing counts twice), and take one
 *   spentByCategory(thatData, month) per month of `months`; pass them to categoryCuts and feeCuts.
 * - cuts: sortCuts of all three lists together. totalCents: the sum of their savingCents.
 * - unlabeledCents: unlabeledAverage(data, months), on the full data.
 * - assumptions: a new copy of ASSUMPTIONS.
 * Changes none of its inputs.
 */
export function costCuts(data: DataSet): CostCuts {
  // No transactions: empty result
  if (data.transactions.length === 0) {
    return { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] };
  }

  // asOf: newest transaction date
  let asOf = "";
  for (const tx of data.transactions) {
    if (tx.date > asOf) asOf = tx.date;
  }

  // months
  const months = fullMonths(data.transactions, asOf);

  // subscriptions
  const allItems = detectItems(data, asOf);
  const subscriptionItems = allItems.filter((item) => item.direction === "out" && item.category === "subscriptions");
  const subscriptionCutsList = subscriptionCuts(subscriptionItems);

  // Collect subscription transaction ids to exclude
  const subscriptionIds = new Set<string>();
  for (const item of subscriptionItems) {
    for (const id of item.ids) {
      subscriptionIds.add(id);
    }
  }

  // Filtered data for categories and fees
  let filteredData: DataSet | undefined;
  if (subscriptionIds.size > 0) {
    filteredData = {
      accounts: data.accounts,
      transactions: data.transactions.filter((tx) => !subscriptionIds.has(tx.id)),
      labels: data.labels,
    };
  }

  // Category and fee sums
  const categorySums: Map<string, number>[] = [];
  const feeSums: Map<string, number>[] = [];
  for (const month of months) {
    const source = filteredData ?? data;
    const spent = spentByCategory(source, month);
    categorySums.push(spent);
    feeSums.push(spent);
  }

  const categoryCutsList = categoryCuts(months, categorySums);
  const feeCutsList = feeCuts(feeSums);

  // Combine and sort
  const allCuts = [...subscriptionCutsList, ...categoryCutsList, ...feeCutsList];
  const sortedCuts = sortCuts(allCuts);

  // totalCents
  let totalCents = 0;
  for (const cut of sortedCuts) {
    totalCents += cut.savingCents;
  }

  // unlabeledCents
  const unlabeledCents = unlabeledAverage(data, months);

  return {
    asOf,
    months,
    cuts: sortedCuts,
    totalCents,
    unlabeledCents,
    assumptions: [...ASSUMPTIONS],
  };
}
// FACTORY:END cost-cuts
