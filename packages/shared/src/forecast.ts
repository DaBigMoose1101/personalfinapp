// Recurring income and bills found in the transactions, and a cash forecast built on them. Pure:
// nothing is stored, nothing reads the clock, and no input is changed. Money is integer cents and
// never -0. Only types from schemas, so the web bundle has no zod.
import { cleanBankText } from "./bank-text.ts";
import { cleanMerchant } from "./labels.ts";
import { formatCents } from "./money.ts";
import type { DataSet } from "./reports.ts";
import type { Account, Category, Transaction } from "./schemas.ts";

export type Cadence = "week" | "two-weeks" | "half-month" | "month";
export type Direction = "in" | "out";
export type Recurring = {
  /** Bank text, cleaned. */
  name: string;
  direction: Direction;
  category: Category | null;
  every: Cadence;
  /** Always positive; the usual amount. */
  amountCents: number;
  /** The amounts used are not all equal. */
  varies: boolean;
  lastDate: string;
  /** Always after asOf. */
  nextDate: string;
};
/** Totals from the start through `date`. */
export type ForecastPoint = {
  days: number;
  date: string;
  inCents: number;
  billsCents: number;
  otherCents: number;
  balanceCents: number;
};
export type ExpectedItem = { date: string; name: string; direction: Direction; amountCents: number };
export type Forecast = {
  startCents: number;
  /** Days 30, 60, 90. */
  points: ForecastPoint[];
  lowest: { date: string; balanceCents: number };
  /** The first 30 days. */
  upcoming: ExpectedItem[];
  assumptions: string[];
};
export type CashForecast = {
  asOf: string | null;
  recurring: Recurring[];
  unavailable: "no-cash-account" | "short-history" | null;
  /** Null exactly when `unavailable` is set. */
  forecast: Forecast | null;
};

/** What is needed to work out when an item is next expected. `days` are days of the month. */
export type Schedule = { every: Cadence; days: number[]; lastDate: string };
/** A recurring item with its days of the month and the ids of every transaction of its group. */
export type DetectedItem = Recurring & { days: number[]; ids: string[] };
/** The transactions of one name on one date, as a positive sum. */
export type Occurrence = { date: string; amountCents: number };
/** The transactions with one name and direction. `occurrences` are the newest ones, oldest first. */
export type NameGroup = {
  name: string;
  direction: Direction;
  category: Category | null;
  ids: string[];
  occurrences: Occurrence[];
};

/** How many of a group's newest occurrences are looked at. */
const MAX_OCCURRENCES = 6;
/** Income and these bills may vary from half to double the median. */
const WIDE_CATEGORIES: readonly string[] = ["housing", "utilities", "insurance", "subscriptions", "loan_payment"];
/** Any other bill may differ from the median by 1/20th (5%). */
const NARROW_DIVISOR = 20;
/** In this order; the first that matches wins. `minGap` to `maxGap` are days between neighbors. */
const CADENCES: readonly { every: Cadence; minimum: number; minGap: number; maxGap: number }[] = [
  { every: "week", minimum: 4, minGap: 6, maxGap: 8 },
  { every: "two-weeks", minimum: 4, minGap: 13, maxGap: 15 },
  { every: "half-month", minimum: 4, minGap: 11, maxGap: 19 },
  { every: "month", minimum: 3, minGap: 25, maxGap: 36 },
];
/** An item has ended once asOf is more than this many days past its first scheduled date. */
const GRACE_DAYS: Record<Cadence, number> = { week: 3, "two-weeks": 5, "half-month": 5, month: 10 };
/** The earliest a month-based item can come again, in days after the last one. */
const MIN_DAYS_AFTER_LAST = { "half-month": 9, month: 20 };
/** The forecast needs this many days of history. */
const MIN_HISTORY_DAYS = 30;
/** Other spending is averaged over at most this many days. */
const WINDOW_DAYS = 90;
const HORIZON_DAYS = 90;
const POINT_DAYS = [30, 60, 90];
const UPCOMING_DAYS = 30;

// FACTORY:BEGIN day-number
/**
 * The days from 1970-01-01 to `date`, in UTC: "1970-01-01" is 0, "1970-01-02" is 1. `date` is a
 * real YYYY-MM-DD date (already validated).
 */
export function dayNumber(date: string): number {
  throw new Error("not implemented");
}
// FACTORY:END day-number

// FACTORY:BEGIN day-date
/**
 * The inverse of dayNumber: the YYYY-MM-DD date (UTC) that is `day` days after 1970-01-01.
 */
export function dayDate(day: number): string {
  throw new Error("not implemented");
}
// FACTORY:END day-date

// FACTORY:BEGIN cash-effect
/**
 * What one transaction does to the user's cash, in signed cents. `accountType` is the type of its
 * account (undefined if unknown); `category` is its label or null. Cases, in order:
 * 1. a "loan" account: 0 (loan interest is covered by the loan payment);
 * 2. "transfer" or "card_payment": 0;
 * 3. "loan_payment": amountCents if it is negative and the account is not "credit", else 0;
 * 4. anything else, unlabeled and unknown accounts included: amountCents. A card purchase counts on
 *    its own date.
 * Never returns -0.
 */
export function cashEffect(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): number {
  throw new Error("not implemented");
}
// FACTORY:END cash-effect

// FACTORY:BEGIN name-of
/**
 * The name a transaction is grouped by: cleanMerchant(merchant); if that is null, the words of
 * cleanBankText(description) that contain no digit, joined by one space ("AUTO LOAN PAYMENT 0405"
 * gives "AUTO LOAN PAYMENT"). Null if that is empty too.
 */
function nameOf(tx: Transaction): string | null {
  throw new Error("not implemented");
}
// FACTORY:END name-of

// FACTORY:BEGIN median-cents
/**
 * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the
 * middle two. Does not change `values` (sort a copy, numerically).
 */
function medianCents(values: number[]): number {
  throw new Error("not implemented");
}
// FACTORY:END median-cents

// FACTORY:BEGIN amount-fits
/**
 * Whether a positive amount `a` is close enough to the positive median `m`:
 * - direction "in", or category in WIDE_CATEGORIES: 2a >= m and a <= 2m;
 * - any other bill, unlabeled (null) included: NARROW_DIVISOR * |a - m| <= m (within 5%).
 */
function amountFits(a: number, m: number, direction: Direction, category: Category | null): boolean {
  throw new Error("not implemented");
}
// FACTORY:END amount-fits

// FACTORY:BEGIN group-by-name
/**
 * Groups the transactions that move cash. Pending ones count. For each transaction of
 * data.transactions (any order):
 * - effect = cashEffect(type of its account, amountCents, its label or null); skip it if 0;
 * - skip a positive effect on a "credit" account (a refund);
 * - name = nameOf(tx); skip it if null;
 * - direction is "in" for a positive effect, "out" for a negative one.
 * Group by exact name AND direction, with a Map (names are bank text such as "constructor"; never a
 * plain object's keys). A label is data.labels[tx.id].category only if Object.hasOwn(data.labels, tx.id).
 * Each group:
 * - ids: the ids of ALL its transactions;
 * - category: that of its newest labeled transaction (by date, then the larger id), or null;
 * - occurrences: its transactions on one date merged into one, with amountCents = Math.abs of the
 *   summed effects; sorted by date ascending; only the newest MAX_OCCURRENCES.
 * Groups may be returned in any order. Changes none of its inputs.
 */
function groupByName(data: DataSet): NameGroup[] {
  throw new Error("not implemented");
}
// FACTORY:END group-by-name

// FACTORY:BEGIN match-cadence
/**
 * The first cadence of CADENCES (in order) that fits these dates (ascending, no duplicates), or null.
 * `fitting` is how many of the occurrences have a fitting amount; it must reach the cadence's
 * `minimum`. Every gap g (days between neighbors, with dayNumber) must be from minGap to maxGap,
 * both included. With n = the number of gaps and total = the sum of the gaps, also:
 * - "two-weeks": total is within 1 of 14 * n;
 * - "half-month": the mean gap is from 14.5 to 16, inclusive (compare 2 * total >= 29 * n and
 *   total <= 16 * n).
 */
function matchCadence(dates: string[], fitting: number): Cadence | null {
  throw new Error("not implemented");
}
// FACTORY:END match-cadence

// FACTORY:BEGIN days-of-month
/**
 * The days of the month an item is scheduled on, from the dates (ascending) its cadence matched on:
 * - "month": [the most common day of the month among them]; a tie goes to the tied day seen most
 *   recently;
 * - "half-month": the days of the last two dates, ascending;
 * - "week" and "two-weeks": [].
 */
function daysOfMonth(every: Cadence, dates: string[]): number[] {
  throw new Error("not implemented");
}
// FACTORY:END days-of-month

// FACTORY:BEGIN scheduled-dates
/**
 * The dates an item is scheduled on after its lastDate, up to `until` (inclusive), ascending, with no
 * duplicates. Late items are NOT moved here.
 * - "week" and "two-weeks": lastDate plus 7, 14, 21, ... (or 14, 28, ...) days.
 * - "month" and "half-month": every date whose day of the month is in item.days, starting at least
 *   MIN_DAYS_AFTER_LAST[every] days after lastDate (20 for month, 9 for half-month; that many days
 *   after is allowed). A day a month lacks becomes that month's last day, and two that land on one
 *   date count once.
 *   Examples for "month": lastDate 2026-11-30, days [1] gives 2027-01-01, ...; lastDate
 *   2026-12-31, days [31] gives 2027-01-31, 2027-02-28, 2027-03-31, ...
 */
function scheduledDates(item: Schedule, until: string): string[] {
  throw new Error("not implemented");
}
// FACTORY:END scheduled-dates

// FACTORY:BEGIN recurring-dates
/**
 * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
 * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
 * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
 * is not after asOf.
 * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
 * ["2026-03-11", "2026-03-15", "2026-03-22"].
 */
export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  throw new Error("not implemented");
}
// FACTORY:END recurring-dates

// FACTORY:BEGIN recurring-from
/**
 * The recurring item a group makes, or null.
 * 1. m = medianCents of the amounts of all its occurrences; an occurrence fits if
 *    amountFits(amount, m, direction, category).
 * 2. If two or more don't fit: null.
 * 3. Try matchCadence on the dates of ALL occurrences, with fitting = the number that fit. If none
 *    matches and exactly one didn't fit, try again on the fitting occurrences only. If still none: null.
 * 4. amountCents = medianCents of the fitting amounts (of all fitting occurrences); varies = those
 *    fitting amounts are not all equal; lastDate = the newest date of the occurrences the cadence
 *    matched on; days = daysOfMonth(every, the dates it matched on); ids, name, direction and
 *    category are the group's.
 * 5. Ended: if asOf is later than the first scheduledDates date plus GRACE_DAYS[every] days: null.
 *    (Asking scheduledDates up to HORIZON_DAYS days after lastDate is always enough to get the first.)
 * 6. nextDate = the first of recurringDates(item, asOf, the date HORIZON_DAYS after asOf).
 * `asOf` is never before an occurrence.
 */
function recurringFrom(group: NameGroup, asOf: string): DetectedItem | null {
  throw new Error("not implemented");
}
// FACTORY:END recurring-from

// FACTORY:BEGIN detect-items
/**
 * recurringFrom for every group of groupByName(data), leaving out the nulls, sorted by direction
 * ("in" first), then nextDate, then name (plain <, not localeCompare).
 */
function detectItems(data: DataSet, asOf: string): DetectedItem[] {
  throw new Error("not implemented");
}
// FACTORY:END detect-items

// FACTORY:BEGIN detect-recurring
/**
 * detectItems(data, asOf) without the extra fields: each result has exactly the keys name, direction,
 * category, every, amountCents, varies, lastDate and nextDate, in the same order of items.
 */
export function detectRecurring(data: DataSet, asOf: string): Recurring[] {
  throw new Error("not implemented");
}
// FACTORY:END detect-recurring

// FACTORY:BEGIN other-spending
/**
 * All other spending over the window firstDate..asOf (both included), as a positive number of cents:
 * minus the sum of cashEffect (account type, amountCents, label or null) over the transactions in the
 * window that have a negative amountCents or are on a "credit" account, leaving out every
 * transaction whose id is in `recurringIds`. So card refunds reduce it, and income that doesn't
 * recur is not in it. If the result is below 0 it is 0. Never -0. Labels only through Object.hasOwn.
 */
function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
  throw new Error("not implemented");
}
// FACTORY:END other-spending

// FACTORY:BEGIN expected-items
/**
 * Every expected payment and receipt with asOf < date <= until: for each item, one entry per date of
 * recurringDates(item, asOf, until), { date, name, direction, amountCents } and no other keys. Sorted
 * by date, then "in" before "out", then name (plain <).
 */
function expectedItems(items: DetectedItem[], asOf: string, until: string): ExpectedItem[] {
  throw new Error("not implemented");
}
// FACTORY:END expected-items

// FACTORY:BEGIN assumptions
/**
 * The forecast's assumptions as sentences, in this order, amounts from formatCents:
 * 1. `Starts with $X in checking and savings.` (X is startCents)
 * 2. "Expects the recurring income and bills listed here to repeat on schedule at their usual amounts."
 * 3. `Takes off about $A a day for all other spending, the average over the last N days.`
 *    (A is Math.round(otherCents / windowDays), N is windowDays)
 * 4. "Leaves out income that doesn't repeat, such as gifts, bonuses and tax refunds."
 * 5. "Counts card purchases on the day they are made, so card payments aren't taken off again."
 * 6. Only if the balanceCents of the "credit" accounts sum to less than 0:
 *    `You owe $Y on credit cards now. Paying that down would take extra cash.` (Y is minus that sum)
 * 7. "Counts loan payments, but not transfers between your accounts."
 * 8. Only if a pending transaction is on a "checking" or "savings" account:
 *    "Some transactions are pending and may not be in the balances yet."
 */
function assumptionsFor(data: DataSet, startCents: number, otherCents: number, windowDays: number): string[] {
  throw new Error("not implemented");
}
// FACTORY:END assumptions

// FACTORY:BEGIN build-forecast
/**
 * The forecast from asOf. `items` are the recurring items, `windowDays` the number of days (ending on
 * asOf) that other spending is averaged over.
 * - startCents: the sum of the balanceCents of "checking" and "savings" accounts.
 * - V = otherSpending(data, the ids of all items, the date windowDays - 1 days before asOf, asOf).
 * - For day k from 1 to HORIZON_DAYS (date = asOf + k): otherCents = Math.round(V * k / windowDays);
 *   inCents and billsCents sum the expectedItems ("in" and "out") with date on or before that day;
 *   balanceCents = startCents + inCents - billsCents - otherCents.
 * - points: days 30, 60 and 90 (POINT_DAYS): { days, date, inCents, billsCents, otherCents, balanceCents }.
 * - lowest: { date, balanceCents } of the smallest balance over days 1 to 90, the earliest on a tie.
 * - upcoming: the expectedItems of days 1 to UPCOMING_DAYS.
 * - assumptions: assumptionsFor(data, startCents, V, windowDays).
 * No value is -0.
 */
function buildForecast(data: DataSet, items: DetectedItem[], asOf: string, windowDays: number): Forecast {
  throw new Error("not implemented");
}
// FACTORY:END build-forecast

// FACTORY:BEGIN cash-forecast
/**
 * Recurring items and the forecast. data.labels holds effective labels.
 * - asOf: the newest transaction date (not the clock), or null without transactions.
 * - recurring: detectRecurring(data, asOf) ([] if asOf is null), filled in even when unavailable.
 * - unavailable, checking in order: no "checking" or "savings" account: "no-cash-account"; no
 *   transactions, or fewer than MIN_HISTORY_DAYS days from the earliest transaction through asOf,
 *   both included: "short-history"; else null.
 * - forecast: null when unavailable, else buildForecast(data, detectItems(data, asOf), asOf,
 *   Math.min(WINDOW_DAYS, days of history)).
 * Changes none of its inputs.
 */
export function cashForecast(data: DataSet): CashForecast {
  throw new Error("not implemented");
}
// FACTORY:END cash-forecast
