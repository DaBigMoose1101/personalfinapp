target: packages/shared/src/forecast.ts
markers: day-number, cash-effect, median-cents, group-by-name, match-cadence, days-of-month

## Functions (current code)

```ts
// FACTORY:BEGIN day-number
/**
 * The days from 1970-01-01 to `date`, in UTC: "1970-01-01" is 0, "1970-01-02" is 1. `date` is a
 * real YYYY-MM-DD date (already validated).
 */
export function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));
}
// FACTORY:END day-number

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
  if (accountType === "transfer" || accountType === "card_payment") return 0;
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents;
}
// FACTORY:END cash-effect

// FACTORY:BEGIN median-cents
/**
 * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the
 * middle two. Does not change `values` (sort a copy, numerically).
 */
function medianCents(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
// FACTORY:END median-cents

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
  const map = new Map<[string, Direction], {
    items: { tx: Transaction; effect: number; category: Category | null }[];
  }>();

  for (const tx of data.transactions) {
    const account = data.accounts.find(a => a.id === tx.accountId);
    const accountType = account?.type;
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;

    const effect = cashEffect(accountType, tx.amountCents, category);
    if (effect === 0) continue;

    // Skip positive effect on credit account (a refund)
    if (effect > 0 && accountType === "credit") continue;

    const name = nameOf(tx);
    if (!name) continue;

    const direction: Direction = effect > 0 ? "in" : "out";
    const key: [string, Direction] = [name, direction];

    if (!map.has(key)) {
      map.set(key, { items: [] });
    }
    map.get(key)!.items.push({ tx, effect, category });
  }

  const result: NameGroup[] = [];

  for (const [key, { items }] of map.entries()) {
    const [name, direction] = key;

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
    gaps.push(dayNumber(dates[i]) - dayNumber(dates[i - 1]));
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
    const day = Number(dates[i].split('-')[2]);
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
```

## Output and diagnosis

```
cashEffect > ignores transfers and card payments: expected -500 to be +0
cashEffect > never returns -0: expected false to be true
detectRecurring > finds a weekly bill: expected [] to have a length of 1 (nothing is ever detected)
tsc: day-number, median-cents, group-by-name (data.labels[tx.id] possibly undefined), match-cadence, days-of-month: "possibly undefined" errors
tsc: cash-effect: accountType compared to "transfer"
```

## Fixes

1. cash-effect: "transfer" and "card_payment" are values of `category`, not of `accountType`. Also never return -0 (amountCents may be -0): return 0 whenever the result would be zero (`amountCents || 0`).
2. group-by-name: the Map is keyed by a new [name, direction] array each time, so equal keys never match. Use a string key such as `direction + "\n" + name` and keep name and direction in the value.
3. day-number, median-cents, group-by-name, match-cadence, days-of-month: fix the type errors with `!`.

## Context

tsconfig has strict and noUncheckedIndexedAccess: an array element or record entry is possibly undefined; use `!` where it surely exists.
Types and constants are at the top of packages/shared/src/forecast.ts. Do not read other files; everything needed is here.

## Tests

packages/shared/src/forecast.test.ts

## Constraints

Keep the doc comments. No new imports, top-level functions or constants.
