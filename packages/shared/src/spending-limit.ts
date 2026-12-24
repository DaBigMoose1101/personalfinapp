// How much is left to spend per day and per week until the end of the calendar month, following the "Spending
// limit" rule in docs/architecture.md. Pure: nothing is stored, nothing reads the clock, and no
// input is changed. Money is integer cents and never -0. Only types from schemas, so the web
// bundle has no zod.
import { dayDate, dayNumber, detectItems, otherSpending, recurringDates, type DetectedItem } from "./forecast.ts";
import { formatCents } from "./money.ts";
import type { DataSet } from "./reports.ts";

export type LimitItem = {
  date: string;
  /** Bank text, cleaned. */
  name: string;
  kind: "income" | "bill" | "debt" | "savings";
  /** Always positive. */
  amountCents: number;
  /** False: already happened; true: still to come. */
  expected: boolean;
};
export type SpendingLimit = {
  /** The month of asOf, such as "2026-12". */
  month: string;
  /** The days from asOf to the last day of the month, both included: 1 on the last day. */
  daysLeft: number;
  incomeCents: number;
  billsCents: number;
  debtCents: number;
  savingsCents: number;
  spentCents: number;
  /** May be negative. */
  leftCents: number;
  /** The next three are all at least 0. */
  perDayCents: number;
  perWeekCents: number;
  shortfallCents: number;
  items: LimitItem[];
  assumptions: string[];
};
/** `limit` is null without recurring income. */
export type SpendingLimitResult = { asOf: string | null; limit: SpendingLimit | null };

/** The order of items with the same date. */
const KIND_ORDER: Record<LimitItem["kind"], number> = { income: 0, bill: 1, debt: 2, savings: 3 };

// FACTORY:BEGIN month-bounds
/**
 * The first and last day of the month of `date` ("YYYY-MM-DD"), worked out in UTC:
 * "2026-02-24" gives { first: "2026-02-01", last: "2026-02-28" }. December ends on the 31st of the
 * same year, and February of a leap year on the 29th. `date` is a valid date; nothing is thrown.
 */
function monthBounds(date: string): { first: string; last: string } {
  throw new Error("not implemented");
}
// FACTORY:END month-bounds

/**
 * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
 * where `transactions` is a new array keeping, in order, only those of data.transactions that have
 * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
 * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
 * safe). Changes none of its inputs.
 */
function savingsData(data: DataSet): DataSet {
  const filteredTransactions = data.transactions.filter(tx => {
    if (tx.amountCents <= 0) return false;
    const account = data.accounts.find(acc => acc.id === tx.accountId);
    if (!account || account.type !== "savings") return false;
    if (!Object.hasOwn(data.labels, tx.id)) return false;
    return data.labels[tx.id]!.category === "transfer";
  });

  return {
    accounts: data.accounts,
    transactions: filteredTransactions,
    labels: {},
  };
}

// FACTORY:BEGIN limit-items
/**
 * Everything counted this calendar month. `periodStart` is the first day of the month and
 * `periodEnd` its last day, INCLUDED. `found` are the recurring items of all the data, `saved`
 * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
 * item of `found` it is "income" if direction is "in", "debt" if direction is "out" and category is
 * "loan_payment", and "bill" for any other "out". Each item gives, with its name and kind:
 * - one entry with expected false per transaction of data.transactions whose id is in item.ids
 *   and whose date is from periodStart to asOf, both included: that transaction's date and
 *   Math.abs(amountCents) (not the item's usual amount);
 * - one entry with expected true per date of recurringDates(item, asOf, periodEnd), with the
 *   item's amountCents. (recurringDates is empty if periodEnd is not after asOf.)
 * Each entry has exactly the keys date, name, kind, amountCents, expected. Sorted by date, then
 * kind (KIND_ORDER), then name (plain <), then amountCents ascending. Changes none of its inputs.
 */
function limitItems(
  data: DataSet,
  found: DetectedItem[],
  saved: DetectedItem[],
  periodStart: string,
  asOf: string,
  periodEnd: string,
): LimitItem[] {
  throw new Error("not implemented");
}
// FACTORY:END limit-items

// FACTORY:BEGIN later-bills
/**
 * The bills and loan payments due in the first 7 days of next month. `nextMonthStart` is the first
 * day of the month after asOf's. The result is the sum of amountCents over every date of
 * recurringDates(item, asOf, the date 6 days after nextMonthStart) that is on or after
 * nextMonthStart, for each item of `found` with direction "out". 0 if there are none. Never -0.
 */
function laterBillsCents(found: DetectedItem[], asOf: string, nextMonthStart: string): number {
  throw new Error("not implemented");
}
// FACTORY:END later-bills

// FACTORY:BEGIN limit-assumptions
/**
 * The assumptions as sentences, in this order, amounts from formatCents (which includes the "$"):
 * 1. "Counts only recurring income, not gifts, bonuses from others or tax refunds."
 * 2. "Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet."
 * 3. "Counts card purchases on the day they are made, so card payments aren't taken off."
 * 4. Only if the balanceCents of the "credit" accounts sum to less than 0:
 *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus
 *    that sum; loan accounts don't count)
 * 5. "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside."
 * 6. "Bills that come less than once a month, such as yearly insurance, count only once they are paid."
 * 7. Only if laterCents > 0: `Leaves $L in bills and loan payments due in the first 7 days of next
 *    month to next month's limit.` (L is laterCents; the sentence is one line, single spaces)
 * 8. "Doesn't look at your account balances."
 */
function limitAssumptions(data: DataSet, laterCents: number): string[] {
  throw new Error("not implemented");
}
// FACTORY:END limit-assumptions

// FACTORY:BEGIN spending-limit
/**
 * The spending limit for the calendar month of asOf. data.labels holds effective labels. Changes
 * none of its inputs; never reads the clock; throws nothing.
 * 1. asOf is the newest transaction date. No transactions: { asOf: null, limit: null }.
 * 2. found = detectItems(data, asOf). No item with direction "in": { asOf, limit: null }.
 * 3. { first, last } = monthBounds(asOf); month = asOf.slice(0, 7);
 *    daysLeft = dayNumber(last) - dayNumber(asOf) + 1.
 * 4. saved = detectItems(savingsData(data), asOf).
 * 5. items = limitItems(data, found, saved, first, asOf, last).
 * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by
 *    kind ("income", "bill", "debt", "savings"). spentCents = otherSpending(data, a Set of the ids
 *    of all items of found, first, asOf).
 *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.
 * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
 *    perWeekCents = perDayCents * Math.min(7, daysLeft);
 *    shortfallCents = Math.max(0, -leftCents).
 * 8. nextMonthStart = the day after `last` (dayDate(dayNumber(last) + 1));
 *    assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart)).
 * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the
 * keys of SpendingLimit, month first.
 */
export function spendingLimit(data: DataSet): SpendingLimitResult {
  throw new Error("not implemented");
}
// FACTORY:END spending-limit
