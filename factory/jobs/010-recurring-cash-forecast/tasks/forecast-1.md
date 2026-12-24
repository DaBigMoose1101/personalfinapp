target: packages/shared/src/forecast.ts
markers: day-number, day-date, cash-effect, name-of, median-cents, amount-fits

## Functions

```ts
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

packages/shared/src/forecast.test.ts (helpers in forecast-fixtures.ts): describe "dayNumber and dayDate", "cashEffect", and "detectRecurring: amounts" / "names and groups".

## Constraints

Use only the existing imports. No new exports or top-level functions or constants (helpers go inside a body). Plain < and > sorting, never localeCompare. Dates only in UTC. Never return -0. Never change an input. Use Map and Set for grouping by bank text, and Object.hasOwn for records.
