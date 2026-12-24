target: packages/shared/src/forecast.ts
markers: other-spending, expected-items, assumptions, build-forecast, cash-forecast

## Functions

```ts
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

packages/shared/src/forecast.test.ts (helpers in forecast-fixtures.ts): describe "cashForecast".

## Constraints

Use only the existing imports. No new exports or top-level functions or constants (helpers go inside a body). Plain < and > sorting, never localeCompare. Dates only in UTC. Never return -0. Never change an input. Use Map and Set for grouping by bank text, and Object.hasOwn for records.
