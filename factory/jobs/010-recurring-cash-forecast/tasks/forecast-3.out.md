# implement forecast-3

target: packages/shared/src/forecast.ts
markers: scheduled-dates, recurring-dates, recurring-from, detect-items, detect-recurring

## Turn 1 (tool_calls)

### Thinking

Let me analyze the task. I need to implement 5 functions in `packages/shared/src/forecast.ts`:

1. `scheduledDates` - generates scheduled dates for an item after its lastDate up to `until`
2. `recurringDates` - scheduled dates with late item handling
3. `recurringFrom` - determines the recurring item from a group of occurrences
4. `detectItems` - runs recurringFrom on all groups
5. `detectRecurring` - simplified version of detectItems

Let me first read the target file to understand the existing code structure and any helpers I can use.

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts"}
```

→

```
    1  // Recurring income and bills found in the transactions, and a cash forecast built on them. Pure:
    2  // nothing is stored, nothing reads the clock, and no input is changed. Money is integer cents and
    3  // never -0. Only types from schemas, so the web bundle has no zod.
    4  import { cleanBankText } from "./bank-text.ts";
    5  import { cleanMerchant } from "./labels.ts";
    6  import { formatCents } from "./money.ts";
    7  import type { DataSet } from "./reports.ts";
    8  import type { Account, Category, Transaction } from "./schemas.ts";
    9  
   10  export type Cadence = "week" | "two-weeks" | "half-month" | "month";
   11  export type Direction = "in" | "out";
   12  export type Recurring = {
   13    /** Bank text, cleaned. */
   14    name: string;
   15    direction: Direction;
   16    category: Category | null;
   17    every: Cadence;
   18    /** Always positive; the usual amount. */
   19    amountCents: number;
   20    /** The amounts used are not all equal. */
   21    varies: boolean;
   22    lastDate: string;
   23    /** Always after asOf. */
   24    nextDate: string;
   25  };
   26  /** Totals from the start through `date`. */
   27  export type ForecastPoint = {
   28    days: number;
   29    date: string;
   30    inCents: number;
   31    billsCents: number;
   32    otherCents: number;
   33    balanceCents: number;
   34  };
   35  export type ExpectedItem = { date: string; name: string; direction: Direction; amountCents: number };
   36  export type Forecast = {
   37    startCents: number;
   38    /** Days 30, 60, 90. */
   39    points: ForecastPoint[];
   40    lowest: { date: string; balanceCents: number };
   41    /** The first 30 days. */
   42    upcoming: ExpectedItem[];
   43    assumptions: string[];
   44  };
   45  export type CashForecast = {
   46    asOf: string | null;
   47    recurring: Recurring[];
   48    unavailable: "no-cash-account" | "short-history" | null;
   49    /** Null exactly when `unavailable` is set. */
   50    forecast: Forecast | null;
   51  };
   52  
   53  /** What is needed to work out when an item is next expected. `days` are days of the month. */
   54  export type Schedule = { every: Cadence; days: number[]; lastDate: string };
   55  /** A recurring item with its days of the month and the ids of every transaction of its group. */
   56  export type DetectedItem = Recurring & { days: number[]; ids: string[] };
   57  /** The transactions of one name on one date, as a positive sum. */
   58  export type Occurrence = { date: string; amountCents: number };
   59  /** The transactions with one name and direction. `occurrences` are the newest ones, oldest first. */
   60  export type NameGroup = {
   61    name: string;
   62    direction: Direction;
   63    category: Category | null;
   64    ids: string[];
   65    occurrences: Occurrence[];
   66  };
   67  
   68  /** How many of a group's newest occurrences are looked at. */
   69  const MAX_OCCURRENCES = 6;
   70  /** Income and these bills may vary from half to double the median. */
   71  const WIDE_CATEGORIES: readonly string[] = ["housing", "utilities", "insurance", "subscriptions", "loan_payment"];
   72  /** Any other bill may differ from the median by 1/20th (5%). */
   73  const NARROW_DIVISOR = 20;
   74  /** In this order; the first that matches wins. `minGap` to `maxGap` are days between neighbors. */
   75  const CADENCES: readonly { every: Cadence; minimum: number; minGap: number; maxGap: number }[] = [
   76    { every: "week", minimum: 4, minGap: 6, maxGap: 8 },
   77    { every: "two-weeks", minimum: 4, minGap: 13, maxGap: 15 },
   78    { every: "half-month", minimum: 4, minGap: 11, maxGap: 19 },
   79    { every: "month", minimum: 3, minGap: 25, maxGap: 36 },
   80  ];
   81  /** An item has ended once asOf is more than this many days past its first scheduled date. */
   82  const GRACE_DAYS: Record<Cadence, number> = { week: 3, "two-weeks": 5, "half-month":
```

### Tool read_file

```
{"path":"packages/shared/src/forecast.test.ts"}
```

→

```
    1  // AC2 to AC4 and AC6.
    2  import { describe, expect, it } from "vitest";
    3  import { cashEffect, cashForecast, dayDate, dayNumber, detectRecurring, recurringDates } from "./forecast.ts";
    4  import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";
    5  
    6  describe("dayNumber and dayDate", () => {
    7    it("counts days from 1970-01-01", () => {
    8      expect([dayNumber("1970-01-01"), dayNumber("1970-01-02"), dayNumber("1969-12-31")]).toEqual([0, 1, -1]);
    9      expect([dayDate(0), dayDate(1), dayDate(-1)]).toEqual(["1970-01-01", "1970-01-02", "1969-12-31"]);
   10    });
   11  
   12    it("round-trips across a leap day", () => {
   13      const start = dayNumber("2028-02-28");
   14      expect([1, 2].map((n) => dayDate(start + n))).toEqual(["2028-02-29", "2028-03-01"]);
   15      expect(dayNumber("2028-03-01") - start).toBe(2);
   16      for (let day = start - 400; day < start + 400; day++) expect(dayNumber(dayDate(day))).toBe(day);
   17    });
   18  });
   19  
   20  describe("cashEffect", () => {
   21    const types = ["checking", "savings", "credit", "loan", undefined] as const;
   22  
   23    it("ignores a loan account", () => {
   24      for (const category of [null, "interest", "loan_payment", "income"] as const) {
   25        expect(cashEffect("loan", -500, category)).toBe(0);
   26        expect(cashEffect("loan", 500, category)).toBe(0);
   27      }
   28    });
   29  
   30    it("ignores transfers and card payments", () => {
   31      for (const type of types) {
   32        for (const category of ["transfer", "card_payment"] as const) {
   33          expect(cashEffect(type, -500, category)).toBe(0);
   34          expect(cashEffect(type, 500, category)).toBe(0);
   35        }
   36      }
   37    });
   38  
   39    it("counts a loan payment once, on the account paying it", () => {
   40      for (const type of ["checking", "savings", undefined] as const) {
   41        expect(cashEffect(type, -500, "loan_payment")).toBe(-500);
   42        expect(cashEffect(type, 500, "loan_payment")).toBe(0);
   43      }
   44      expect(cashEffect("credit", -500, "loan_payment")).toBe(0);
   45      expect(cashEffect("credit", 500, "loan_payment")).toBe(0);
   46    });
   47  
   48    it("counts everything else as it is", () => {
   49      for (const type of ["checking", "savings", "credit", undefined] as const) {
   50        for (const category of [null, "dining", "income", "Kids"]) {
   51          expect(cashEffect(type, -500, category)).toBe(-500);
   52          expect(cashEffect(type, 500, category)).toBe(500);
   53        }
   54      }
   55    });
   56  
   57    it("never returns -0", () => {
   58      for (const type of types) {
   59        expect(Object.is(cashEffect(type, -0, null), 0)).toBe(true);
   60        expect(Object.is(cashEffect(type, 0, "loan_payment"), 0)).toBe(true);
   61      }
   62    });
   63  });
   64  
   65  describe("recurringDates", () => {
   66    const month = (days: number[], lastDate: string) => ({ every: "month" as const, days, lastDate });
   67  
   68    it("gives the first of the next month, with until included", () => {
   69      const item = month([1], "2026-11-30");
   70      expect(recurringDates(item, "2026-11-30", "2027-01-01")).toEqual(["2027-01-01"]);
   71      expect(recurringDates(item, "2026-11-30", "2026-12-31")).toEqual([]);
   72    });
   73  
   74    it("uses the last day of a month that lacks the day", () => {
   75      expect(recurringDates(month([31], "2026-12-31"), "2026-12-31", "2027-04-01"))
   76        .toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
   77    });
   78  
   79    it("handles a leap February", () => {
   80      expect(recurringDates(month([31], "2028-01-31"), "2028-01-31", "2028-03-31")).toEqual(["2028-02-29", "2028-03-31"]);
   81      expect(recurringDates(month([30], "2028-01-30"), "2028-01-30", "2028-03-30")).toEqual(["2028-02-29", "2028-03-3
```

## Turn 2 (tool_calls)

### Thinking

Let me continue reading the test file and also the fixtures to understand the data structures better.

### Tool read_file

```
{"path":"packages/shared/src/forecast.test.ts","start_line":400}
```

→

```
  400      const extra = forecastOf([...PAY, ...RENT, { date: "2026-03-20", cents: -900000, merchant: "Landlord" }]);
  401      expect(extra.points[2]!.otherCents).toBe(0);
  402    });
  403  
  404    it("gives 0, never less, when refunds exceed spending", () => {
  405      const forecast = forecastOf([...BASE, { date: "2026-03-10", cents: 20000, merchant: "Store", accountId: "card" }]);
  406      for (const p of forecast.points) expect(Object.is(p.otherCents, 0)).toBe(true);
  407    });
  408  
  409    it("averages over the last 90 days only", () => {
  410      const before = { date: "2025-12-31", cents: -900000, merchant: "Old" };
  411      expect(forecastOf([...BASE, before]).points[2]!.otherCents).toBe(9000);
  412      const first = { date: "2026-01-01", cents: -900, merchant: "First" };
  413      expect(forecastOf([...BASE, first]).points[2]!.otherCents).toBe(9900);
  414    });
  415  
  416    it("uses the days there are when there are fewer than 90", () => {
  417      const forecast = forecastOf([{ date: "2026-03-02", cents: -3000 }, { date: "2026-03-31", cents: -3000, merchant: "Other" }]);
  418      expect(forecast.assumptions[2]).toBe("Takes off about $2.00 a day for all other spending, the average over the last 30 days.");
  419      expect(forecast.points.map((p) => p.otherCents)).toEqual([6000, 12000, 18000]);
  420    });
  421  
  422    it("refuses 29 days of history and accepts 30", () => {
  423      const run = (first: string) => cashForecast(dataSet([{ date: first, cents: -1 }, { date: "2026-03-31", cents: -1 }]));
  424      expect(run("2026-03-03")).toMatchObject({ unavailable: "short-history", forecast: null, asOf: "2026-03-31" });
  425      expect(run("2026-03-02").unavailable).toBeNull();
  426      expect(run("2026-03-02").forecast).not.toBeNull();
  427    });
  428  
  429    it("still lists recurring items when unavailable", () => {
  430      const short = cashForecast(dataSet(series(WEEKS, -1000)));
  431      expect(short.unavailable).toBe("short-history");
  432      expect(short.recurring).toHaveLength(1);
  433      const noCash = cashForecast(dataSet(series(MONTHS, -1000, { accountId: "card" }), [account("card", "credit")]));
  434      expect(noCash).toMatchObject({ unavailable: "no-cash-account", forecast: null });
  435      expect(noCash.recurring).toHaveLength(1);
  436    });
  437  
  438    it("handles no data", () => {
  439      expect(cashForecast({ accounts: [], transactions: [], labels: {} }))
  440        .toStrictEqual({ asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null });
  441      expect(cashForecast(dataSet([])))
  442        .toStrictEqual({ asOf: null, recurring: [], unavailable: "short-history", forecast: null });
  443    });
  444  });
[lines 400-444 of 444]
```

### Tool read_file

```
{"path":"packages/shared/src/forecast-fixtures.ts"}
```

→

```
    1  // Hand-made data for the forecast tests.
    2  import type { DataSet } from "./reports.ts";
    3  import type { Account, Category, Transaction } from "./schemas.ts";
    4  
    5  export const account = (id: string, type: Account["type"], balanceCents = 0): Account => ({
    6    id, name: id, institution: "Test Bank", type, balanceCents, creditLimitCents: null,
    7  });
    8  
    9  export type Spec = {
   10    date: string;
   11    cents: number;
   12    merchant?: string | null;
   13    description?: string;
   14    accountId?: string;
   15    category?: Category;
   16    pending?: boolean;
   17  };
   18  
   19  /** Accounts "chk", "sav", "card" and "loan", with ids t1, t2, ... in the given order. */
   20  export function dataSet(specs: Spec[], accounts?: Account[]): DataSet {
   21    const transactions: Transaction[] = [];
   22    const labels: DataSet["labels"] = {};
   23    specs.forEach((s, i) => {
   24      const id = `t${i + 1}`;
   25      transactions.push({
   26        id, accountId: s.accountId ?? "chk", date: s.date, amountCents: s.cents,
   27        description: s.description ?? "BANK TEXT", merchant: s.merchant === undefined ? "Shop" : s.merchant,
   28        pending: s.pending ?? false, pendingTransactionId: null,
   29      });
   30      if (s.category !== undefined) labels[id] = { category: s.category, setBy: "agent" };
   31    });
   32    return {
   33      accounts: accounts ?? [account("chk", "checking", 100000), account("sav", "savings", 50000), account("card", "credit"), account("loan", "loan", -500000)],
   34      transactions,
   35      labels,
   36    };
   37  }
   38  
   39  /** The same payee on each date. */
   40  export const series = (dates: string[], cents: number | number[], extra: Omit<Spec, "date" | "cents"> = {}): Spec[] =>
   41    dates.map((date, i) => ({ date, cents: typeof cents === "number" ? cents : cents[i]!, ...extra }));
```

## Turn 3 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me implement each function:

1. **scheduledDates**: Generate scheduled dates for an item after its lastDate up to `until` (inclusive).
   - For "week" and "two-weeks": lastDate + 7, 14, 21... or 14, 28, 42... days
   - For "month" and "half-month": every date whose day of the month is in item.days, starting at least MIN_DAYS_AFTER_LAST[every] days after lastDate

2. **recurringDates**: scheduledDates, but if the first scheduled date is on or before asOf, it moves to the day after asOf, and later dates stay on schedule (those not after asOf are dropped).

3. **recurringFrom**: Determine the recurring item from a group of occurrences.

4. **detectItems**: recurringFrom for every group, sorted by direction, nextDate, name.

5. **detectRecurring**: detectItems without extra fields.

Let me start implementing:

### scheduledDates

```typescript
function scheduledDates(item: Schedule, until: string): string[] {
  const { every, days, lastDate } = item;
  const lastDay = dayNumber(lastDate);
  const untilDay = dayNumber(until);
  const result: string[] = [];
  const seen = new Set<number>();
  
  if (every === "week") {
    for (let day = lastDay + 7; day <= untilDay; day += 7) {
      if (!seen.has(day)) {
        seen.add(day);
        result.push(dayDate(day));
      }
    }
  } else if (every === "two-weeks") {
    for (let day = lastDay + 14; day <= untilDay; day += 14) {
      if (!seen.has(day)) {
        seen.add(day);
        result.push(dayDate(day));
      }
    }
  } else {
    // month or half-month
    const minDays = MIN_DAYS_AFTER_LAST[every];
    const startDate = lastDay + minDays;
    
    // We need to generate dates for each day in item.days
    // Starting from startDate, we iterate through months
    // For each day in item.days, we find the next occurrence
    
    // First, let's figure out what month and year to start from
    // We need to find the first date >= startDate that has a day in item.days
    
    // Parse lastDate to get year and month
    const [lastYear, lastMonth] = lastDate.split('-').map(Number);
    
    // Start from the month after lastDate
    let year = lastYear;
    let month = lastMonth + 1;
    
    // Advance year/month until we reach a date >= startDate
    const startDayNum = startDate;
    while (true) {
      const firstOfMonth = new Date(Date.UTC(year, month - 1, 1));
      const firstDayNum = Math.floor(firstOfMonth.getTime() / (1000 * 60 * 60 * 24));
      if (firstDayNum > untilDay) break;
      
      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      
      for (const day of days) {
        const targetDay = Math.min(day, lastDayOfMonth);
        const candidateDate = new Date(Date.UTC(year, month - 1, targetDay));
        const candidateDayNum = Math.floor(candidateDate.getTime() / (1000 * 60 * 60 * 24));
        
        if (candidateDayNum >= startDayNum && candidateDayNum <= untilDay && !seen.has(candidateDayNum)) {
          seen.add(candidateDayNum);
          result.push(dayDate(candidateDayNum));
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
```

For week and two-weeks cadences, I'm iterating through dates by adding 7 or 14 days respectively to the last date. For month-based items, I need to calculate the minimum days after the last occurrence, then iterate through subsequent months checking each day in the item's days array, clamping to the month's actual last day and collecting valid dates within the range.

The `recurringDates` function filters scheduled dates to only include those strictly after `asOf` and up to `until`, then adjusts the first scheduled date if it falls on or before `asOf` by moving it to the day after.

For week-based recurring items, I'm generating dates by starting from `lastDate + 7` and incrementing by 7 days until reaching `until`, collecting each valid date in the result.

For two-weeks, the pattern is similar but increments by 14 days instead. For month and half-month cadences, I need to iterate through months starting from the one after the last date, checking each day in the item's days array against the month's actual length to avoid invalid dates like February 30th.

For each valid day combination, I calculate the target day number and only include it if it falls within the valid range (after the minimum days after lastDate and up to the target date), while also tracking seen dates to prevent duplicates.

The function returns the accumulated result array, and then `recurringDates` is exported which takes an item, asOf date, and until date as parameters.

For the recurringDates function, I'm filtering the scheduled dates to only include those strictly after asOf and up to until. If the first scheduled date falls on or before asOf, I need to adjust it to the day after asOf and then continue with the rest of the dates, shifting them forward by the cadence interval.

For week-based schedules, the gap is 7 days, so I calculate how many intervals fit between the adjusted date and the original first date, then generate subsequent dates by adding multiples of that gap. For two-week schedules, I use a 14-day gap instead.

For month and half-month frequencies, I need to iterate through each day in the item's days array and generate dates across months, starting from the month after the last date and continuing through the target date.

For each candidate date formed by combining a year, month, and day from the item's schedule, I calculate its day number and check if it falls within the valid range—after the adjusted start date and on or before the until date. I track seen dates to avoid duplicates, and only add valid dates to the result before moving to the next month.

Now I'm reconsidering the logic for handling late items. When the first scheduled date is on or before asOf, it should move to the day after asOf, and subsequent dates should stay on their regular schedule with any dates not after asOf dropped. I need to work through the example more carefully: with lastDate 2026-03-01, asOf 2026-03-10, and until 2026-03-22, the scheduled dates would be 2026-03-08, 2026-03-15, and 2026-03-22, but I should verify how the adjustment applies to each one.

The key insight is that once the first date gets bumped to the day after asOf, the remaining dates shift forward by that same gap. So if the original first scheduled date was 7 days after lastDate and it's now moved to 2026-03-11 (the day after asOf), then the second date moves from 14 days to 21 days after lastDate, and the third from 21 days to 28 days. This means I need to recalculate all subsequent dates based on this new offset.

For month and half-month cadences, the approach is similar: I find the first scheduled date that falls on or before asOf, then generate all dates from that adjusted point onward, keeping only those that come after asOf.

For week and two-weeks patterns, I calculate the gap between the original first scheduled date and the day after asOf, then add multiples of that gap to generate the remaining dates. For month and half-month, I iterate through months starting from the one after the last date, collecting dates until I reach the until date.

For recurringFrom, I need to find the median amount across all occurrences, then filter which ones fit that median based on direction and category. If more than one occurrence doesn't fit, the function returns null. Otherwise, I try matching the cadence using all occurrences first, and if that fails with exactly one misfit, I retry with just the fitting occurrences.

When neither attempt succeeds, I return null. If a cadence matches, I calculate the median amount from the fitting occurrences and determine if they vary. The last date becomes the newest date from the matched set, and I derive the days of the month from the cadence and matched dates.

For the group, I check if it's ended by comparing asOf against the first scheduled date plus the grace period for that cadence. Then I compute the next date by calling recurringDates with the horizon offset, and return the complete item with all computed properties.

Looking at the test case, the grace period check

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":400}
```

→

```
  400   * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
  401   * ["2026-03-11", "2026-03-15", "2026-03-22"].
  402   */
  403  export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  404    throw new Error("not implemented");
  405  }
  406  // FACTORY:END recurring-dates
  407  
  408  // FACTORY:BEGIN recurring-from
  409  /**
  410   * The recurring item a group makes, or null.
  411   * 1. m = medianCents of the amounts of all its occurrences; an occurrence fits if
  412   *    amountFits(amount, m, direction, category).
  413   * 2. If two or more don't fit: null.
  414   * 3. Try matchCadence on the dates of ALL occurrences, with fitting = the number that fit. If none
  415   *    matches and exactly one didn't fit, try again on the fitting occurrences only. If still none: null.
  416   * 4. amountCents = medianCents of the fitting amounts (of all fitting occurrences); varies = those
  417   *    fitting amounts are not all equal; lastDate = the newest date of the occurrences the cadence
  418   *    matched on; days = daysOfMonth(every, the dates it matched on); ids, name, direction and
  419   *    category are the group's.
  420   * 5. Ended: if asOf is later than the first scheduledDates date plus GRACE_DAYS[every] days: null.
  421   *    (Asking scheduledDates up to HORIZON_DAYS days after lastDate is always enough to get the first.)
  422   * 6. nextDate = the first of recurringDates(item, asOf, the date HORIZON_DAYS after asOf).
  423   * `asOf` is never before an occurrence.
  424   */
  425  function recurringFrom(group: NameGroup, asOf: string): DetectedItem | null {
  426    throw new Error("not implemented");
  427  }
  428  // FACTORY:END recurring-from
  429  
  430  // FACTORY:BEGIN detect-items
  431  /**
  432   * recurringFrom for every group of groupByName(data), leaving out the nulls, sorted by direction
  433   * ("in" first), then nextDate, then name (plain <, not localeCompare).
  434   */
  435  function detectItems(data: DataSet, asOf: string): DetectedItem[] {
  436    throw new Error("not implemented");
  437  }
  438  // FACTORY:END detect-items
  439  
  440  // FACTORY:BEGIN detect-recurring
  441  /**
  442   * detectItems(data, asOf) without the extra fields: each result has exactly the keys name, direction,
  443   * category, every, amountCents, varies, lastDate and nextDate, in the same order of items.
  444   */
  445  export function detectRecurring(data: DataSet, asOf: string): Recurring[] {
  446    throw new Error("not implemented");
  447  }
  448  // FACTORY:END detect-recurring
  449  
  450  // FACTORY:BEGIN other-spending
  451  /**
  452   * All other spending over the window firstDate..asOf (both included), as a positive number of cents:
  453   * minus the sum of cashEffect (account type, amountCents, label or null) over the transactions in the
  454   * window that have a negative amountCents or are on a "credit" account, leaving out every
  455   * transaction whose id is in `recurringIds`. So card refunds reduce it, and income that doesn't
  456   * recur is not in it. If the result is below 0 it is 0. Never -0. Labels only through Object.hasOwn.
  457   */
  458  function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
  459    throw new Error("not implemented");
  460  }
  461  // FACTORY:END other-spending
  462  
  463  // FACTORY:BEGIN expected-items
  464  /**
  465   * Every expected payment and receipt with asOf < date <= until: for each item, one entry per date of
  466   * recurringDates(item, asOf, until), { date, name, direction, amountCents } and no other keys. Sorted
  467   * by date, then "in" before "out", then name (plain <).
  468   */
  469  function expectedItems(items: DetectedItem[], asOf: string, until: string): ExpectedItem[] {
  470    throw new Error("not implemented");
  471  }
  472  // FACTORY:END expected-items
  473  
  47
```

## Turn 4 (tool_calls)

### Thinking

Now I have the full picture. Let me implement the functions. Let me start with `scheduledDates`:

For `scheduledDates`:
- "week": lastDate + 7, 14, 21, ... days
- "two-weeks": lastDate + 14, 28, 42, ... days
- "month" and "half-month": every date whose day of the month is in item.days, starting at least MIN_DAYS_AFTER_LAST[every] days after lastDate

For month/half-month, I need to:
1. Start from the month after lastDate
2. For each month, check each day in item.days
3. If the day exists in that month (or use the last day), and the date is >= lastDate + MIN_DAYS_AFTER_LAST, add it
4. Deduplicate (two days landing on the same date count once)

For `recurringDates`:
- Get scheduledDates from lastDate + 1 (since we need dates > lastDate) up to until
- Actually, looking at the example: lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22
  - scheduledDates gives: 2026-03-08, 2026-03-15, 2026-03-22
  - asOf is 2026-03-10, so the first date (2026-03-08) is on or before asOf
  - It moves to the day after asOf: 2026-03-11
  - The gap between first scheduled and day after asOf is 2026-03-11 - 2026-03-08 = 3 days
  - So subsequent dates shift by 3: 2026-03-15 + 3 = 2026-03-18, 2026-03-22 + 3 = 2026-03-25
  - But the expected output is ["2026-03-11", "2026-03-15", "2026-03-22"]
  
Wait, that doesn't match. Let me re-read the doc:
"a FIRST scheduled date on or before asOf is late: it moves to the day after asOf, and later dates stay on schedule (those not after asOf are dropped)."

So "later dates stay on schedule" means they keep their original scheduled dates! Only the first late date moves. So:
- First scheduled date (2026-03-08) is on or before asOf (2026-03-10), so it moves to 2026-03-11
- Later dates stay on schedule: 2026-03-15, 2026-03-22
- But we only include dates > asOf: 2026-03-11, 2026-03-15, 2026-03-22

That matches!

So the algorithm is:
1. Get scheduledDates from lastDate + 1 (or lastDate + minGap) up to until
2. Filter to dates > asOf
3. If the first filtered date was originally on or before asOf, replace it with the day after asOf

Actually, let me think again. The scheduledDates function returns dates after lastDate. So for the week example:
- lastDate = 2026-03-01
- scheduledDates(up to 2026-03-22) = ["2026-03-08", "2026-03-15", "2026-03-22"]

Now for recurringDates:
- Filter to dates > asOf (2026-03-10): ["2026-03-15", "2026-03-22"]
- The first scheduled date (2026-03-08) was on or before asOf, so it's late
- It moves to the day after asOf: 2026-03-11
- Later dates stay on schedule: 2026-03-15, 2026-03-22
- Result: ["2026-03-11", "2026-03-15", "2026-03-22"]

But wait, what if the first scheduled date is after asOf? Then no adjustment needed.

What if there are no scheduled dates after asOf? Then empty.

What if the first scheduled date is on or before asOf, but there are no other dates after asOf? Then we just get the day after asOf (if it's <= until).

Hmm, but the doc says "later dates stay on schedule (those not after asOf are dropped)". So if the first date is late and moves to day after asOf, and there are no other dates after asOf, we just get [day after asOf].

But what if the first scheduled date IS after asOf? Then no adjustment, and we just return the scheduled dates > asOf.

Let me also consider: what if multiple scheduled dates are on or before asOf? The doc says "a FIRST scheduled date on or before asOf is late". So only the first one moves.

OK, so the algorithm:
1. Get all scheduledDates from lastDate + 1 up to until
2. If the first scheduled date is on or before asOf:
   - Replace it with the day after asOf
   - Keep the rest as-is
   - Filter to dates > asOf
3. If the first scheduled date is after asOf:
   - Just filter to dates > asOf

Wait, but the doc says "Empty if `until` is not after asOf". So if until <= asOf, return [].

Let me code this up:

```typescript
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
    
    // Get lastDate's year and month
    const [lastYear, lastMonth] = lastDate.split('-').map(Number);
    
    let year = lastYear;
    let month = lastMonth + 1;
    
    while (true) {
      // Check if the first day of this month is beyond until
      const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));
      const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));
      if (firstOfMonthNum > untilDay) break;
      
      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      
      for (const d of days) {
        const effectiveDay = Math.min(d, lastDayOfMonth);
        const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));
        const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));
        
        if (candidateNum >= startDay && candidateNum <= untilDay) {
          result.push(dayDate(candidateNum));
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
```

Wait, but for month/half-month, the doc says "A day a month lacks becomes that month's last day, and two that land on one date count once." So if days = [30, 31], and February has 28 days, both 30 and 31 map to 28, so we only add 2027-02-28 once.

My current code handles this by iterating through days and potentially adding the same date twice. I need to deduplicate. Let me use a Set:

```typescript
function scheduledDates(item: Schedule, until: string): string[] {
  const { every, days, lastDate } =

### Reply

Now I have a clear understanding of all the functions. Let me implement them one by one.

### Tool write_function

```
{"marker":"scheduled-dates","code":"function scheduledDates(item: Schedule, until: string): string[] {\n  const { every, days, lastDate } = item;\n  const lastDay = dayNumber(lastDate);\n  const untilDay = dayNumber(until);\n  const result: string[] = [];\n\n  if (every === \"week\") {\n    for (let day = lastDay + 7; day <= untilDay; day += 7) {\n      result.push(dayDate(day));\n    }\n  } else if (every === \"two-weeks\") {\n    for (let day = lastDay + 14; day <= untilDay; day += 14) {\n      result.push(dayDate(day));\n    }\n  } else {\n    // month or half-month\n    const minDays = MIN_DAYS_AFTER_LAST[every];\n    const startDay = lastDay + minDays;\n\n    // Parse lastDate to get year and month\n    const [lastYear, lastMonth] = lastDate.split('-').map(Number);\n\n    let year = lastYear;\n    let month = lastMonth + 1;\n\n    while (true) {\n      // Check if the first day of this month is beyond until\n      const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));\n      const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));\n      if (firstOfMonthNum > untilDay) break;\n\n      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();\n\n      // Use a Set to deduplicate dates where two days land on the same date\n      const seenInMonth = new Set<string>();\n      for (const d of days) {\n        const effectiveDay = Math.min(d, lastDayOfMonth);\n        const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));\n        const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));\n\n        if (candidateNum >= startDay && candidateNum <= untilDay) {\n          const dateStr = dayDate(candidateNum);\n          if (!seenInMonth.has(dateStr)) {\n            seenInMonth.add(dateStr);\n            result.push(dateStr);\n          }\n        }\n      }\n\n      month++;\n      if (month > 12) {\n        month = 1;\n        year++;\n      }\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 70 lines between the scheduled-dates markers; still to write: recurring-dates, recurring-from, detect-items, detect-recurring
```

## Turn 5 (tool_calls)

### Thinking

Good, scheduled-dates is done. Now let me implement recurring-dates.

For recurringDates:
1. Get scheduledDates from lastDate up to until
2. If the first scheduled date is on or before asOf, replace it with the day after asOf
3. Filter to dates > asOf (since we want asOf < d <= until)

Wait, looking at the test:
```typescript
expect(recurringDates(item, "2026-11-30", "2027-01-01")).toEqual(["2027-01-01"]);
```
where item = month([1], "2026-11-30").

scheduledDates for month([1], "2026-11-30", "2027-01-01"):
- lastDate = 2026-11-30, minDays = 20
- startDay = dayNumber("2026-11-30") + 20
- For month 12 (December 2026): day 1 of December 2026 = dayNumber("2026-12-01")
  - Is dayNumber("2026-12-01") >= startDay? Let me check...
  - dayNumber("2026-11-30") + 20 = dayNumber("2026-11-30") + 20
  - dayNumber("2026-12-01") = dayNumber("2026-11-30") + 1
  - So we need dates >= dayNumber("2026-11-30") + 20
  - December 1 is only 1 day after Nov 30, so it's before the start
  - January 1 is 31 days after Nov 30, so it's >= 20 days after. ✓

So scheduledDates gives ["2027-01-01"].

Now for recurringDates with asOf = "2026-11-30":
- scheduledDates = ["2027-01-01"]
- First scheduled date (2027-01-01) is after asOf (2026-11-30), so no adjustment
- Filter to dates > asOf: ["2027-01-01"]
- Result: ["2027-01-01"] ✓

Another test:
```typescript
expect(recurringDates(item, "2026-11-30", "2026-12-31")).toEqual([]);
```
- scheduledDates for until = "2026-12-31": 
  - December 1 is 1 day after Nov 30, which is < 20, so not included
  - No dates in December that are >= 20 days after Nov 30 (Dec 20 would be day 20, but we need day 1)
  - Wait, days = [1], so we only look at day 1 of each month
  - December 1 is day 1, which is 1 day after Nov 30, which is < 20
  - So no dates in December
  - scheduledDates = []
- Result: [] ✓

Another test:
```typescript
const item = { every: "week" as const, days: [], lastDate: "2026-03-01" };
expect(recurringDates(item, "2026-03-10", "2026-03-22")).toEqual(["2026-03-11", "2026-03-15", "2026-03-22"]);
```
- scheduledDates for until = "2026-03-22":
  - lastDate + 7 = 2026-03-08
  - lastDate + 14 = 2026-03-15
  - lastDate + 21 = 2026-03-22
  - Result: ["2026-03-08", "2026-03-15", "2026-03-22"]
- First scheduled date (2026-03-08) is on or before asOf (2026-03-10), so replace with day after asOf = 2026-03-11
- Result after adjustment: ["2026-03-11", "2026-03-15", "2026-03-22"]
- Filter to dates > asOf (2026-03-10): all are > 2026-03-10
- Result: ["2026-03-11", "2026-03-15", "2026-03-22"] ✓

Another test:
```typescript
expect(recurringDates(item, "2026-03-08", "2026-03-15")).toEqual(["2026-03-09", "2026-03-15"]);
```
- scheduledDates for until = "2026-03-15":
  - 2026-03-08, 2026-03-15
- First scheduled date (2026-03-08) is on or before asOf (2026-03-08), so replace with 2026-03-09
- Result after adjustment: ["2026-03-09", "2026-03-15"]
- Filter to dates > asOf (2026-03-08): both are > 2026-03-08
- Result: ["2026-03-09", "2026-03-15"] ✓

Another test:
```typescript
expect(recurringDates(item, "2026-03-10", "2026-03-10")).toEqual([]);
```
- until = asOf, so return [] ✓

Now for month/half-month with late first date:
```typescript
const item = { every: "half-month" as const, days: [15, 31], lastDate: "2027-01-31" };
expect(recurringDates(item, "2027-01-31", "2027-03-31"))
  .toEqual(["2027-02-15", "2027-02-28", "2027-03-15", "2027-03-31"]);
```
- scheduledDates for until = "2027-03-31":
  - minDays = 9, startDay = dayNumber("2027-01-31") + 9
  - February 2027: day 15 is >= startDay? dayNumber("2027-02-15") - dayNumber("2027-01-31") = 15, which is >= 9. ✓
  - February 2027: day 31 doesn't exist, so use day 28. dayNumber("2027-02-28") - dayNumber("2027-01-31") = 28, which is >= 9. ✓
  - March 2027: day 15 is >= startDay. ✓
  - March 2027: day 31 is >= startDay. ✓
  - Result: ["2027-02-15", "2027-02-28", "2027-03-15", "2027-03-31"]
- First scheduled date (2027-02-15) is after asOf (2027-01-31), so no adjustment
- Filter to dates > asOf: all are > 2027-01-31
- Result: ["2027-02-15", "2027-02-28", "2027-03-15", "2027-03-31"] ✓

Now let me implement recurringDates:

```typescript
export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  if (until <= asOf) return [];
  
 

### Tool write_function

```
{"marker":"recurring-dates","code":"export function recurringDates(item: Schedule, asOf: string, until: string): string[] {\n  if (until <= asOf) return [];\n\n  const scheduled = scheduledDates(item, until);\n  if (scheduled.length === 0) return [];\n\n  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf\n  if (scheduled[0] <= asOf) {\n    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];\n    // Filter to dates > asOf\n    return adjusted.filter(d => d > asOf);\n  }\n\n  // First scheduled date is after asOf, just filter\n  return scheduled.filter(d => d > asOf);\n}"}
```

→

```
OK: wrote 24 lines between the recurring-dates markers; still to write: recurring-from, detect-items, detect-recurring
```

## Turn 6 (length)

### Thinking

Good. Now let me implement recurringFrom.

The algorithm:
1. m = medianCents of the amounts of all occurrences
2. An occurrence fits if amountFits(amount, m, direction, category)
3. If two or more don't fit: null
4. Try matchCadence on all dates with fitting count. If none matches and exactly one didn't fit, try again on fitting occurrences only. If still none: null.
5. amountCents = medianCents of fitting amounts; varies = not all equal; lastDate = newest date of matched occurrences; days = daysOfMonth(every, matched dates)
6. Ended: if asOf > first scheduledDates date + GRACE_DAYS[every]: null
7. nextDate = first of recurringDates(item, asOf, asOf + HORIZON_DAYS)

Let me trace through the test:
```typescript
const WEEKS = ["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23"];
expect(one(series(WEEKS, -1000))).toStrictEqual({
  name: "Shop", direction: "out", category: null, every: "week", amountCents: 1000, varies: false,
  lastDate: "2026-03-23", nextDate: "2026-03-30",
});
```

- group has 4 occurrences, all with amount 1000
- m = medianCents([1000, 1000, 1000, 1000]) = 1000
- All fit (amountFits(1000, 1000, "out", null)): NARROW_DIVISOR * |1000 - 1000| = 0 <= 1000 ✓
- fitting = 4
- matchCadence(["2026-03-02",

## ERROR

wrote 2/5; missing: recurring-from, detect-items, detect-recurring
