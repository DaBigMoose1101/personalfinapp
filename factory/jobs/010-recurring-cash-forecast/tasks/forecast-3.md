target: packages/shared/src/forecast.ts
markers: scheduled-dates, recurring-dates, recurring-from, detect-items, detect-recurring

## Functions

```ts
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

```

## Context

Already imported in the target: cleanBankText (bank-text.ts), cleanMerchant(merchant: string | null): string | null (labels.ts), formatCents(cents): string (money.ts), types DataSet, Account, Category, Transaction.
DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, { category: Category }> }.
Transaction = { id, accountId, date: "YYYY-MM-DD", amountCents, description: string, merchant: string | null, pending: boolean }.
Account = { id, type: "checking"|"savings"|"credit"|"loan", balanceCents }.
The other functions of the file exist or will be written in other calls; call them by their names. Types and constants at the top of the file:

```ts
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

```
Do not read other files unless needed.

## Tests

packages/shared/src/forecast.test.ts (helpers in forecast-fixtures.ts): describe "recurringDates" and the "detectRecurring: ..." describes.

## Constraints

Use only the existing imports. No new exports or top-level functions or constants (helpers go inside a body). Plain < and > sorting, never localeCompare. Dates only in UTC. Never return -0. Never change an input. Use Map and Set for grouping by bank text, and Object.hasOwn for records.
