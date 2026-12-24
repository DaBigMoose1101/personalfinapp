target: packages/shared/src/forecast.ts
markers: group-by-name, match-cadence, days-of-month

## Functions

```ts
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

packages/shared/src/forecast.test.ts (helpers in forecast-fixtures.ts): the "detectRecurring: ..." describes.

## Constraints

Use only the existing imports. No new exports or top-level functions or constants (helpers go inside a body). Plain < and > sorting, never localeCompare. Dates only in UTC. Never return -0. Never change an input. Use Map and Set for grouping by bank text, and Object.hasOwn for records.
