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
  const [year, month, day] = date.split('-').map(Number);
  const d = new Date(Date.UTC(year!, month! - 1, day!));
  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));
}
// FACTORY:END day-number

// FACTORY:BEGIN day-date
/**
 * The inverse of dayNumber: the YYYY-MM-DD date (UTC) that is `day` days after 1970-01-01.
 */
export function dayDate(day: number): string {
  const ms = day * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const date = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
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
  if (accountType === "loan") return 0;
  if (category === "transfer" || category === "card_payment") return 0;
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents || 0;
}
// FACTORY:END cash-effect

// FACTORY:BEGIN name-of
/**
 * The name a transaction is grouped by: cleanMerchant(merchant); if that is null, the words of
 * cleanBankText(description) that contain no digit, joined by one space ("AUTO LOAN PAYMENT 0405"
 * gives "AUTO LOAN PAYMENT"). Null if that is empty too.
 */
function nameOf(tx: Transaction): string | null {
  const merchantName = cleanMerchant(tx.merchant);
  if (merchantName) return merchantName;

  const bankText = cleanBankText(tx.description);
  const words = bankText.split(/\s+/).filter(word => !/\d/.test(word));
  if (words.length === 0) return null;
  return words.join(' ');
}
// FACTORY:END name-of

// FACTORY:BEGIN median-cents
/**
 * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the
 * middle two. Does not change `values` (sort a copy, numerically).
 */
function medianCents(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid]!;
  }
  return Math.round((sorted[mid - 1]! + sorted[mid]!) / 2);
}
// FACTORY:END median-cents

// FACTORY:BEGIN amount-fits
/**
 * Whether a positive amount `a` is close enough to the positive median `m`:
 * - direction "in", or category in WIDE_CATEGORIES: 2a >= m and a <= 2m;
 * - any other bill, unlabeled (null) included: NARROW_DIVISOR * |a - m| <= m (within 5%).
 */
function amountFits(a: number, m: number, direction: Direction, category: Category | null): boolean {
  if (direction === "in" || (category !== null && WIDE_CATEGORIES.includes(category))) {
    return 2 * a >= m && a <= 2 * m;
  }
  return NARROW_DIVISOR * Math.abs(a - m) <= m;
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
  const map = new Map<string, {
    name: string;
    direction: Direction;
    items: { tx: Transaction; effect: number; category: Category | null }[];
  }>();

  for (const tx of data.transactions) {
    const account = data.accounts.find(a => a.id === tx.accountId);
    const accountType = account?.type;
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;

    const effect = cashEffect(accountType, tx.amountCents, category);
    if (effect === 0) continue;

    // Skip positive effect on credit account (a refund)
    if (effect > 0 && accountType === "credit") continue;

    const name = nameOf(tx);
    if (!name) continue;

    const direction: Direction = effect > 0 ? "in" : "out";
    const key = direction + "\n" + name;

    if (!map.has(key)) {
      map.set(key, { name, direction, items: [] });
    }
    map.get(key)!.items.push({ tx, effect, category });
  }

  const result: NameGroup[] = [];

  for (const [key, { name, direction, items }] of map.entries()) {
    // ids: all transaction ids
    const ids = items.map(i => i.tx.id);

    // category: newest labeled transaction (by date, then larger id)
    let category: Category | null = null;
    let newestLabeled: { date: string; id: string } | null = null;
    for (const item of items) {
      if (item.category !== null) {
        if (newestLabeled === null ||
            item.tx.date > newestLabeled.date ||
            (item.tx.date === newestLabeled.date && item.tx.id > newestLabeled.id)) {
          newestLabeled = { date: item.tx.date, id: item.tx.id };
          category = item.category;
        }
      }
    }

    // occurrences: transactions on one date merged, amountCents = Math.abs(summed effects)
    const dateMap = new Map<string, number>();
    for (const item of items) {
      const existing = dateMap.get(item.tx.date) || 0;
      dateMap.set(item.tx.date, existing + item.effect);
    }

    const occurrences: Occurrence[] = [];
    for (const [date, sum] of dateMap.entries()) {
      occurrences.push({ date, amountCents: Math.abs(sum) });
    }

    // Sort by date ascending
    occurrences.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    // Only newest MAX_OCCURRENCES
    const trimmed = occurrences.slice(-MAX_OCCURRENCES);

    result.push({ name, direction, category, ids, occurrences: trimmed });
  }

  return result;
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
  const n = dates.length - 1;
  if (n <= 0) return null;

  // Calculate gaps
  const gaps: number[] = [];
  for (let i = 1; i < dates.length; i++) {
    gaps.push(dayNumber(dates[i]!) - dayNumber(dates[i - 1]!));
  }

  for (const cadence of CADENCES) {
    // Check if fitting count meets minimum
    if (fitting < cadence.minimum) continue;

    // Check all gaps are within range
    const allGapsInRange = gaps.every(g => g >= cadence.minGap && g <= cadence.maxGap);
    if (!allGapsInRange) continue;

    // Special checks for two-weeks and half-month
    if (cadence.every === "two-weeks") {
      const total = gaps.reduce((a, b) => a + b, 0);
      if (Math.abs(total - 14 * n) > 1) continue;
    } else if (cadence.every === "half-month") {
      const total = gaps.reduce((a, b) => a + b, 0);
      // mean gap is from 14.5 to 16, inclusive
      // 2 * total >= 29 * n and total <= 16 * n
      if (2 * total < 29 * n || total > 16 * n) continue;
    }

    return cadence.every;
  }

  return null;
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
  if (every === "week" || every === "two-weeks") {
    return [];
  }

  if (every === "half-month") {
    // The days of the last two dates, ascending
    if (dates.length < 2) return [];
    const lastTwo = dates.slice(-2);
    return lastTwo.map(d => Number(d.split('-')[2])).sort((a, b) => a - b);
  }

  // "month": the most common day of the month among them; a tie goes to the tied day seen most recently
  const dayCounts = new Map<number, number>();
  const lastSeen = new Map<number, number>(); // day -> index of last occurrence
  for (let i = 0; i < dates.length; i++) {
    const day = Number(dates[i]!.split('-')[2]);
    dayCounts.set(day, (dayCounts.get(day) || 0) + 1);
    lastSeen.set(day, i);
  }

  if (dayCounts.size === 0) return [];

  // Find the most common day; tie goes to the one seen most recently (largest index)
  let bestDay = -1;
  let bestCount = 0;
  let bestLastSeen = -1;
  for (const [day, count] of dayCounts.entries()) {
    const ls = lastSeen.get(day)!;
    if (count > bestCount || (count === bestCount && ls > bestLastSeen)) {
      bestDay = day;
      bestCount = count;
      bestLastSeen = ls;
    }
  }

  return bestDay >= 0 ? [bestDay] : [];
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
  const { every, days, lastDate } = item;
  const lastDay = dayNumber(lastDate);
  const untilDay = dayNumber(until);
  const result: string[] = [];

  if (every === "week") {
    for (let day = lastDay + 7; day <= untilDay; day += 7) {
      result.push(dayDate(day));
    }
  } else if (every === "two-weeks") {
    for (let day = lastDay + 14; day <= untilDay; day += 14) {
      result.push(dayDate(day));
    }
  } else {
    // month or half-month
    const minDays = MIN_DAYS_AFTER_LAST[every];
    const startDay = lastDay + minDays;

    // Parse lastDate to get year and month
    const [lastYear, lastMonth] = lastDate.split('-').map(Number);
    let year = lastYear!;
    let month = lastMonth!;

    while (true) {
      // Check if the first day of this month is beyond until
      const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));
      const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));
      if (firstOfMonthNum > untilDay) break;

      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

      // Use a Set to deduplicate dates where two days land on the same date
      const seenInMonth = new Set<string>();
      for (const d of days) {
        const effectiveDay = Math.min(d, lastDayOfMonth);
        const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));
        const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));

        if (candidateNum >= startDay && candidateNum <= untilDay) {
          const dateStr = dayDate(candidateNum);
          if (!seenInMonth.has(dateStr)) {
            seenInMonth.add(dateStr);
            result.push(dateStr);
          }
        }
      }

      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
    }
  }

  return result;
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
  if (until <= asOf) return [];

  const scheduled = scheduledDates(item, until);
  if (scheduled.length === 0) return [];

  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  if (scheduled[0]! <= asOf) {
    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
    // Filter to dates > asOf
    return adjusted.filter(d => d > asOf);
  }

  // First scheduled date is after asOf, just filter
  return scheduled.filter(d => d > asOf);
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
  const { name, direction, category, ids, occurrences } = group;

  // Step 1: Calculate medianCents of all amounts
  const amounts = occurrences.map(o => o.amountCents);
  const m = medianCents(amounts);

  // Determine which occurrences fit
  const fittingIndices: number[] = [];
  for (let i = 0; i < occurrences.length; i++) {
    if (amountFits(occurrences[i]!.amountCents, m, direction, category)) {
      fittingIndices.push(i);
    }
  }
  const fittingCount = fittingIndices.length;

  // Step 2: If two or more don't fit: null
  if (occurrences.length - fittingCount >= 2) {
    return null;
  }

  // Step 3: Try matchCadence on ALL occurrences with fitting count
  const allDates = occurrences.map(o => o.date);
  let cadence: Cadence | null = matchCadence(allDates, fittingCount);
  let usedFittingOnly = false;

  // If none matches and exactly one didn't fit, try again on the fitting occurrences only
  if (!cadence && (occurrences.length - fittingCount) === 1) {
    const fittingDates = fittingIndices.map(i => occurrences[i]!.date);
    cadence = matchCadence(fittingDates, fittingCount);
    usedFittingOnly = true;
  }

  // If still none: null
  if (!cadence) {
    return null;
  }

  // Determine the dates the cadence matched on
  let matchedDates: string[];
  if (usedFittingOnly && fittingCount < occurrences.length) {
    // Used fitting-only dates (the retry matched)
    matchedDates = fittingIndices.map(i => occurrences[i]!.date);
  } else {
    // First call on all dates matched (or all fit)
    matchedDates = allDates;
  }

  // Step 4: amountCents = medianCents of the fitting amounts
  const fittingAmounts = fittingIndices.map(i => occurrences[i]!.amountCents);
  const amountCents = medianCents(fittingAmounts);
  const varies = fittingAmounts.length > 0 && !fittingAmounts.every(a => a === fittingAmounts[0]);

  // lastDate = the newest date of the occurrences the cadence matched on
  const lastDate = matchedDates[matchedDates.length - 1]!;

  // days = daysOfMonth(every, the dates it matched on)
  const days = daysOfMonth(cadence, matchedDates);

  // Step 5: Ended check
  const schedule: Schedule = { every: cadence, days, lastDate };
  const horizonDate = dayDate(dayNumber(lastDate) + HORIZON_DAYS);
  const firstScheduledDates = scheduledDates(schedule, horizonDate);

  if (firstScheduledDates.length > 0) {
    const firstScheduledDay = dayNumber(firstScheduledDates[0]!);
    const graceEndDay = firstScheduledDay + GRACE_DAYS[cadence];
    const asOfDay = dayNumber(asOf);
    if (asOfDay > graceEndDay) {
      return null;
    }
  }

  // Step 6: nextDate
  const until = dayDate(dayNumber(asOf) + HORIZON_DAYS);
  const recurringDatesList = recurringDates({ every: cadence, days, lastDate }, asOf, until);
  const nextDate = recurringDatesList[0]!;

  return {
    name,
    direction,
    category,
    every: cadence,
    amountCents,
    varies,
    lastDate,
    nextDate,
    days,
    ids,
  };
}
// FACTORY:END recurring-from

// FACTORY:BEGIN detect-items
/**
 * recurringFrom for every group of groupByName(data), leaving out the nulls, sorted by direction
 * ("in" first), then nextDate, then name (plain <, not localeCompare).
 */
function detectItems(data: DataSet, asOf: string): DetectedItem[] {
  const groups = groupByName(data);
  const items: DetectedItem[] = [];

  for (const group of groups) {
    const item = recurringFrom(group, asOf);
    if (item !== null) {
      items.push(item);
    }
  }

  // Sort by direction ("in" first), then nextDate, then name (plain <)
  items.sort((a, b) => {
    if (a.direction < b.direction) return -1;
    if (a.direction > b.direction) return 1;
    if (a.nextDate < b.nextDate) return -1;
    if (a.nextDate > b.nextDate) return 1;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return 0;
  });

  return items;
}
// FACTORY:END detect-items

// FACTORY:BEGIN detect-recurring
/**
 * detectItems(data, asOf) without the extra fields: each result has exactly the keys name, direction,
 * category, every, amountCents, varies, lastDate and nextDate, in the same order of items.
 */
export function detectRecurring(data: DataSet, asOf: string): Recurring[] {
  const items = detectItems(data, asOf);

  // Return each result without the extra fields (days, ids)
  return items.map(item => ({
    name: item.name,
    direction: item.direction,
    category: item.category,
    every: item.every,
    amountCents: item.amountCents,
    varies: item.varies,
    lastDate: item.lastDate,
    nextDate: item.nextDate,
  }));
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
  let total = 0;
  for (const tx of data.transactions) {
    // Only include transactions in the window firstDate..asOf (both included)
    if (tx.date < firstDate || tx.date > asOf) continue;
    // Only include transactions with negative amountCents or on a "credit" account
    if (tx.amountCents >= 0) {
      const account = data.accounts.find(a => a.id === tx.accountId);
      if (!account || account.type !== "credit") continue;
    }
    // Leave out transactions whose id is in recurringIds
    if (recurringIds.has(tx.id)) continue;
    // Get the label only through Object.hasOwn
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;
    const account = data.accounts.find(a => a.id === tx.accountId)!;
    const accountType = account.type;
    const effect = cashEffect(accountType, tx.amountCents, category);
    total += effect;
  }
  // If the result is below 0 it is 0. Never -0.
  return total < 0 ? -total : 0;
}
// FACTORY:END other-spending

// FACTORY:BEGIN expected-items
/**
 * Every expected payment and receipt with asOf < date <= until: for each item, one entry per date of
 * recurringDates(item, asOf, until), { date, name, direction, amountCents } and no other keys. Sorted
 * by date, then "in" before "out", then name (plain <).
 */
function expectedItems(items: DetectedItem[], asOf: string, until: string): ExpectedItem[] {
  const result: ExpectedItem[] = [];

  for (const item of items) {
    const dates = recurringDates(item, asOf, until);
    for (const date of dates) {
      result.push({ date, name: item.name, direction: item.direction, amountCents: item.amountCents });
    }
  }

  // Sort by date, then "in" before "out", then name (plain <)
  result.sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    if (a.direction < b.direction) return -1;
    if (a.direction > b.direction) return 1;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return 0;
  });

  return result;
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
  const result: string[] = [];

  // 1. Starts with $X in checking and savings.
  result.push(`Starts with ${formatCents(startCents)} in checking and savings.`);

  // 2. Expects the recurring income and bills listed here to repeat on schedule at their usual amounts.
  result.push("Expects the recurring income and bills listed here to repeat on schedule at their usual amounts.");

  // 3. Takes off about $A a day for all other spending, the average over the last N days.
  const dailyAvg = Math.round(otherCents / windowDays);
  result.push(`Takes off about ${formatCents(dailyAvg)} a day for all other spending, the average over the last ${windowDays} days.`);

  // 4. Leaves out income that doesn't repeat, such as gifts, bonuses and tax refunds.
  result.push("Leaves out income that doesn't repeat, such as gifts, bonuses and tax refunds.");

  // 5. Counts card purchases on the day they are made, so card payments aren't taken off again.
  result.push("Counts card purchases on the day they are made, so card payments aren't taken off again.");

  // 6. Only if the balanceCents of the "credit" accounts sum to less than 0
  let creditSum = 0;
  for (const account of data.accounts) {
    if (account.type === "credit") {
      creditSum += account.balanceCents;
    }
  }
  if (creditSum < 0) {
    result.push(`You owe ${formatCents(-creditSum)} on credit cards now. Paying that down would take extra cash.`);
  }

  // 7. Counts loan payments, but not transfers between your accounts.
  result.push("Counts loan payments, but not transfers between your accounts.");

  // 8. Only if a pending transaction is on a "checking" or "savings" account
  let hasPendingOnCashAccount = false;
  for (const tx of data.transactions) {
    if (tx.pending) {
      const account = data.accounts.find(a => a.id === tx.accountId);
      if (account && (account.type === "checking" || account.type === "savings")) {
        hasPendingOnCashAccount = true;
        break;
      }
    }
  }
  if (hasPendingOnCashAccount) {
    result.push("Some transactions are pending and may not be in the balances yet.");
  }

  return result;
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
  // startCents: the sum of the balanceCents of "checking" and "savings" accounts
  let startCents = 0;
  for (const account of data.accounts) {
    if (account.type === "checking" || account.type === "savings") {
      startCents += account.balanceCents;
    }
  }
  // Never -0
  if (startCents === 0) startCents = 0;

  // Collect all item ids
  const allItemIds = new Set<string>();
  for (const item of items) {
    for (const id of item.ids) {
      allItemIds.add(id);
    }
  }

  // V = otherSpending(data, the ids of all items, the date windowDays - 1 days before asOf, asOf)
  const firstDate = dayDate(dayNumber(asOf) - (windowDays - 1));
  const V = otherSpending(data, allItemIds, firstDate, asOf);

  // Get all expected items for the full horizon
  const until = dayDate(dayNumber(asOf) + HORIZON_DAYS);
  const allExpectedItems = expectedItems(items, asOf, until);

  // For day k from 1 to HORIZON_DAYS
  const points: ForecastPoint[] = [];
  let lowestBalance = Infinity;
  let lowestDate = "";
  let cumulativeIn = 0;
  let cumulativeBills = 0;
  let cumulativeOther = 0;

  // We need to track expected items by date for cumulative sums
  let itemIndex = 0;

  for (let k = 1; k <= HORIZON_DAYS; k++) {
    const date = dayDate(dayNumber(asOf) + k);

    // Add expected items with date on or before this day
    while (itemIndex < allExpectedItems.length && allExpectedItems[itemIndex]!.date <= date) {
      const ei = allExpectedItems[itemIndex]!;
      if (ei.direction === "in") {
        cumulativeIn += ei.amountCents;
      } else {
        cumulativeBills += ei.amountCents;
      }
      itemIndex++;
    }

    // otherCents = Math.round(V * k / windowDays)
    const otherCents = Math.round(V * k / windowDays);

    // balanceCents = startCents + inCents - billsCents - otherCents
    const balanceCents = startCents + cumulativeIn - cumulativeBills - otherCents;

    // Track lowest
    if (balanceCents < lowestBalance) {
      lowestBalance = balanceCents;
      lowestDate = date;
    }

    // Store point if it's one of the POINT_DAYS
    if (POINT_DAYS.includes(k)) {
      points.push({
        days: k,
        date,
        inCents: cumulativeIn,
        billsCents: cumulativeBills,
        otherCents,
        balanceCents,
      });
    }
  }

  // upcoming: the expectedItems of days 1 to UPCOMING_DAYS
  const upcomingUntil = dayDate(dayNumber(asOf) + UPCOMING_DAYS);
  const upcoming = expectedItems(items, asOf, upcomingUntil);

  // assumptions: assumptionsFor(data, startCents, V, windowDays)
  const assumptions = assumptionsFor(data, startCents, V, windowDays);

  return {
    startCents,
    points,
    lowest: { date: lowestDate, balanceCents: lowestBalance },
    upcoming,
    assumptions,
  };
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
  // asOf: the newest transaction date (not the clock), or null without transactions
  let asOf: string | null = null;
  if (data.transactions.length > 0) {
    asOf = data.transactions.reduce((latest, tx) => tx.date > latest ? tx.date : latest, "");
  }

  // recurring: detectRecurring(data, asOf) ([] if asOf is null)
  const recurring = asOf !== null ? detectRecurring(data, asOf) : [];

  // unavailable, checking in order
  // no "checking" or "savings" account: "no-cash-account"
  const hasCashAccount = data.accounts.some(a => a.type === "checking" || a.type === "savings");
  if (!hasCashAccount) {
    return { asOf, recurring, unavailable: "no-cash-account", forecast: null };
  }

  // no transactions, or fewer than MIN_HISTORY_DAYS days from the earliest transaction through asOf, both included: "short-history"
  if (asOf === null || data.transactions.length === 0) {
    return { asOf, recurring, unavailable: "short-history", forecast: null };
  }

  const earliestDate = data.transactions.reduce((earliest, tx) => tx.date < earliest ? tx.date : earliest, data.transactions[0]!.date);
  const historyDays = dayNumber(asOf) - dayNumber(earliestDate) + 1; // both included
  if (historyDays < MIN_HISTORY_DAYS) {
    return { asOf, recurring, unavailable: "short-history", forecast: null };
  }

  // forecast: null when unavailable, else buildForecast(data, detectItems(data, asOf), asOf, Math.min(WINDOW_DAYS, days of history))
  const windowDays = Math.min(WINDOW_DAYS, historyDays);
  const items = detectItems(data, asOf);
  const forecast = buildForecast(data, items, asOf, windowDays);

  return { asOf, recurring, unavailable: null, forecast };
}
// FACTORY:END cash-forecast
