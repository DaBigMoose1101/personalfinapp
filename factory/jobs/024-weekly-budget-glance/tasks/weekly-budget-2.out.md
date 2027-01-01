# implement weekly-budget-2

target: packages/shared/src/weekly-budget.ts
markers: weekly-budget

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, types, and any existing implementations.

### Tool read_file

```
{"path":"packages/shared/src/weekly-budget.ts"}
```

→

```
    1  // This calendar week's budget, worked out from the spending limit's numbers, following the "Spending
    2  // limit" rule in docs/architecture.md. Pure: nothing is stored, nothing reads the clock, and no
    3  // input is changed. Money is integer cents and never -0. Only types from schemas, so the web
    4  // bundle has no zod.
    5  import { dayDate, dayNumber, detectItems, otherSpending } from "./forecast.ts";
    6  import type { DataSet } from "./reports.ts";
    7  import { limitItems, monthBounds, savingsData } from "./spending-limit.ts";
    8  
    9  export type WeeklyBudget = {
   10    /** The month of today, such as "2026-12". */
   11    month: string;
   12    /** The first day covered, included. */
   13    firstDate: string;
   14    /** The last day covered, included. */
   15    lastDate: string;
   16    /** The newest transaction date; null without transactions. */
   17    newestDate: string | null;
   18    /** At least 0. */
   19    spentCents: number;
   20    /** Null without recurring income. */
   21    budget: null | {
   22      /** May be negative. */
   23      leftAtStartCents: number;
   24      /** firstDate to the month's last day, both included. */
   25      daysLeft: number;
   26      /** firstDate to lastDate, both included: 1 to 7. */
   27      days: number;
   28      /** At least 0. */
   29      budgetCents: number;
   30      /** budgetCents - spentCents; negative means over. */
   31      remainingCents: number;
   32      /** At least 0, for the whole month as of now. */
   33      shortfallCents: number;
   34    };
   35  };
   36  
   37  // FACTORY:BEGIN week-dates
   38  /**
   39   * The days of today's calendar week (Monday to Sunday) that lie in today's month. `today` is a
   40   * valid "YYYY-MM-DD" date. With { first, last } = monthBounds(today) and n = dayNumber(today),
   41   * Monday is the day n - ((n + 3) % 7) and Sunday is Monday + 6 (day numbers; turn them into dates
   42   * with dayDate). firstDate is the later of Monday and `first`; lastDate is the earlier of Sunday
   43   * and `last`. "2026-12-31" (a Thursday) gives { firstDate: "2026-12-28", lastDate: "2026-12-31" };
   44   * "2026-03-01" (a Sunday) gives "2026-03-01" for both. Never reads the clock; throws nothing.
   45   */
   46  export function weekDates(today: string): { firstDate: string; lastDate: string } {
   47    const { first, last } = monthBounds(today);
   48    const n = dayNumber(today);
   49    const monday = n - ((n + 3) % 7);
   50    const sunday = monday + 6;
   51    const firstDate = dayDate(Math.max(dayNumber(first), monday));
   52    const lastDate = dayDate(Math.min(dayNumber(last), sunday));
   53    return { firstDate, lastDate };
   54  }
   55  // FACTORY:END week-dates
   56  
   57  // FACTORY:BEGIN weekly-budget
   58  /**
   59   * The budget for the days of weekDates(today). data.labels holds effective labels. `today` is a
   60   * valid "YYYY-MM-DD" date. Changes none of its inputs; never reads the clock; throws nothing; no
   61   * number is -0.
   62   * 1. { firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today);
   63   *    month = today.slice(0, 7).
   64   * 2. newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate,
   65   *    newestDate: null, spentCents: 0, budget: null }.
   66   * 3. found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a
   67   *    paycheck look ended). ids = a Set of all ids of all items of found.
   68   *    spentCents = otherSpending(data, ids, firstDate, lastDate).
   69   *    No item of found with direction "in": budget is null.
   70   * 4. saved = detectItems(savingsData(data), newestDate).
   71   *    items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items
   72   *    with date >= first and date <= last (when the newest data is from another month, limitItems
   73   *    also r
```

### Tool read_file

```
{"path":"packages/shared/src/weekly-budget.test.ts"}
```

→

```
    1  // Spec 024, AC2 to AC8: this week's budget, with numbers worked out by hand.
    2  import { describe, expect, it } from "vitest";
    3  import { dataSet, series, type Spec } from "./forecast-fixtures.ts";
    4  import { weeklyBudgetReport } from "./reports.ts";
    5  import { spendingLimit } from "./spending-limit.ts";
    6  import { weekDates, weeklyBudget, type WeeklyBudget } from "./weekly-budget.ts";
    7  
    8  const PAY = series(["2026-01-09", "2026-01-23", "2026-02-06", "2026-02-20"], 200000, { merchant: "Employer", category: "income" });
    9  const monthly = (day: string, cents: number, extra: Omit<Spec, "date" | "cents">) =>
   10    series([`2025-12-${day}`, `2026-01-${day}`, `2026-02-${day}`], cents, extra);
   11  const RENT = monthly("01", -120000, { merchant: "Landlord", category: "housing" });
   12  const cafe = (date = "2026-02-24", cents = -500): Spec => ({ date, cents, merchant: "Cafe" });
   13  const BASE = [...PAY, ...RENT, cafe()];
   14  
   15  /** The result, checking that no number is -0 and the input is unchanged. */
   16  function week(specs: Spec[], today: string): WeeklyBudget {
   17    const data = dataSet(specs);
   18    const copy = structuredClone(data);
   19    const result = weeklyBudget(data, today);
   20    expect(data).toEqual(copy);
   21    for (const value of [...Object.values(result), ...Object.values(result.budget ?? {})]) {
   22      expect(Object.is(value, -0)).toBe(false);
   23    }
   24    return result;
   25  }
   26  
   27  describe("weekDates (AC5)", () => {
   28    it.each([
   29      ["2026-02-25", "2026-02-23", "2026-02-28"],
   30      ["2026-03-03", "2026-03-02", "2026-03-08"],
   31      ["2026-03-01", "2026-03-01", "2026-03-01"],
   32      ["2026-12-31", "2026-12-28", "2026-12-31"],
   33      ["2027-01-01", "2027-01-01", "2027-01-03"],
   34      ["2028-02-29", "2028-02-28", "2028-02-29"],
   35      ["2026-02-09", "2026-02-09", "2026-02-15"],
   36      ["2026-02-15", "2026-02-09", "2026-02-15"],
   37    ])("today %s covers %s to %s", (today, firstDate, lastDate) => {
   38      expect(weekDates(today)).toEqual({ firstDate, lastDate });
   39    });
   40  });
   41  
   42  describe("weeklyBudget", () => {
   43    it("works out the week (AC2)", () => {
   44      expect(week(BASE, "2026-02-25")).toEqual({
   45        month: "2026-02", firstDate: "2026-02-23", lastDate: "2026-02-28", newestDate: "2026-02-24", spentCents: 500,
   46        budget: { leftAtStartCents: 280000, daysLeft: 6, days: 6, budgetCents: 279996, remainingCents: 279496, shortfallCents: 0 },
   47      });
   48    });
   49  
   50    it("goes over budget with a purchase this week (AC3)", () => {
   51      const result = week([...BASE, cafe("2026-02-23", -300000)], "2026-02-25");
   52      expect(result.spentCents).toBe(300500);
   53      expect(result.budget).toMatchObject({ budgetCents: 279996, remainingCents: -20504, shortfallCents: 20500 });
   54    });
   55  
   56    it("has a budget of zero after a purchase last week (AC3)", () => {
   57      const result = week([...BASE, cafe("2026-02-22", -300000)], "2026-02-25");
   58      expect(result.spentCents).toBe(500);
   59      expect(result.budget).toMatchObject({ leftAtStartCents: -20000, budgetCents: 0, remainingCents: -500, shortfallCents: 20500 });
   60    });
   61  
   62    it("budgets the current week from old data (AC4)", () => {
   63      expect(week(BASE, "2026-03-03")).toEqual({
   64        month: "2026-03", firstDate: "2026-03-02", lastDate: "2026-03-08", newestDate: "2026-02-24", spentCents: 0,
   65        budget: { leftAtStartCents: 280000, daysLeft: 30, days: 7, budgetCents: 65331, remainingCents: 65331, shortfallCents: 0 },
   66      });
   67    });
   68  
   69    it("counts only the month's dates when the newest data is from another month", () => {
   70      expect(week(BASE, "2026-04-08").budget).toMatchObject({ leftAtStartCents: 280000, daysLeft: 25, days: 7, budgetCents: 784
```

## Turn 2 (tool_calls)

### Thinking

Now let me look at the helper functions to understand their exact behavior:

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
{"path":"packages/shared/src/spending-limit.ts"}
```

→

```
    1  // How much is left to spend per day and per week until the end of the calendar month, following the "Spending
    2  // limit" rule in docs/architecture.md. Pure: nothing is stored, nothing reads the clock, and no
    3  // input is changed. Money is integer cents and never -0. Only types from schemas, so the web
    4  // bundle has no zod.
    5  import { dayDate, dayNumber, detectItems, otherSpending, recurringDates, type DetectedItem } from "./forecast.ts";
    6  import { formatCents } from "./money.ts";
    7  import type { DataSet } from "./reports.ts";
    8  
    9  export type LimitItem = {
   10    date: string;
   11    /** Bank text, cleaned. */
   12    name: string;
   13    kind: "income" | "bill" | "debt" | "savings";
   14    /** Always positive. */
   15    amountCents: number;
   16    /** False: already happened; true: still to come. */
   17    expected: boolean;
   18  };
   19  export type SpendingLimit = {
   20    /** The month of asOf, such as "2026-12". */
   21    month: string;
   22    /** The days from asOf to the last day of the month, both included: 1 on the last day. */
   23    daysLeft: number;
   24    incomeCents: number;
   25    billsCents: number;
   26    debtCents: number;
   27    savingsCents: number;
   28    spentCents: number;
   29    /** May be negative. */
   30    leftCents: number;
   31    /** The next three are all at least 0. */
   32    perDayCents: number;
   33    perWeekCents: number;
   34    shortfallCents: number;
   35    items: LimitItem[];
   36    assumptions: string[];
   37  };
   38  /** `limit` is null without recurring income. */
   39  export type SpendingLimitResult = { asOf: string | null; limit: SpendingLimit | null };
   40  
   41  /** The order of items with the same date. */
   42  const KIND_ORDER: Record<LimitItem["kind"], number> = { income: 0, bill: 1, debt: 2, savings: 3 };
   43  
   44  /**
   45   * The first and last day of the month of `date` ("YYYY-MM-DD"), worked out in UTC:
   46   * "2026-02-24" gives { first: "2026-02-01", last: "2026-02-28" }. December ends on the 31st of the
   47   * same year, and February of a leap year on the 29th. `date` is a valid date; nothing is thrown.
   48   */
   49  export function monthBounds(date: string): { first: string; last: string } {
   50    const [year, month] = date.split('-').map(Number);
   51    const first = `${year}-${String(month!).padStart(2, '0')}-01`;
   52    const lastDate = new Date(Date.UTC(year!, month!, 0));
   53    const lastDay = lastDate.getUTCDate();
   54    const last = `${year}-${String(month!).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
   55    return { first, last };
   56  }
   57  
   58  /**
   59   * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
   60   * where `transactions` is a new array keeping, in order, only those of data.transactions that have
   61   * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
   62   * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
   63   * safe). Changes none of its inputs.
   64   */
   65  export function savingsData(data: DataSet): DataSet {
   66    const filteredTransactions = data.transactions.filter(tx => {
   67      if (tx.amountCents <= 0) return false;
   68      const account = data.accounts.find(acc => acc.id === tx.accountId);
   69      if (!account || account.type !== "savings") return false;
   70      if (!Object.hasOwn(data.labels, tx.id)) return false;
   71      return data.labels[tx.id]!.category === "transfer";
   72    });
   73  
   74    return {
   75      accounts: data.accounts,
   76      transactions: filteredTransactions,
   77      labels: {},
   78    };
   79  }
   80  
   81  /**
   82   * Everything counted this calendar month. `periodStart` is the first day of the month and
   83   * `periodEnd` its last day, INCLUDED. `found` 
```

## Turn 3 (tool_calls)

### Thinking

Now let me read the `detectItems` and `otherSpending` functions from forecast.ts to understand their signatures:

### Tool grep

```
{"pattern":"export function detectItems","path":"packages/shared/src/forecast.ts"}
```

→

```
packages/shared/src/forecast.ts:565: export function detectItems(data: DataSet, asOf: string): DetectedItem[] {
```

### Tool grep

```
{"pattern":"export function otherSpending","path":"packages/shared/src/forecast.ts"}
```

→

```
packages/shared/src/forecast.ts:617: export function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
```

## Turn 4 (tool_calls)

### Thinking

Let me read those functions:

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":565,"end_line":700}
```

→

```
  565  export function detectItems(data: DataSet, asOf: string): DetectedItem[] {
  566    const groups = groupByName(data);
  567    const items: DetectedItem[] = [];
  568  
  569    for (const group of groups) {
  570      const item = recurringFrom(group, asOf);
  571      if (item !== null) {
  572        items.push(item);
  573      }
  574    }
  575  
  576    // Sort by direction ("in" first), then nextDate, then name (plain <)
  577    items.sort((a, b) => {
  578      if (a.direction < b.direction) return -1;
  579      if (a.direction > b.direction) return 1;
  580      if (a.nextDate < b.nextDate) return -1;
  581      if (a.nextDate > b.nextDate) return 1;
  582      if (a.name < b.name) return -1;
  583      if (a.name > b.name) return 1;
  584      return 0;
  585    });
  586  
  587    return items;
  588  }
  589  
  590  /**
  591   * detectItems(data, asOf) without the extra fields: each result has exactly the keys name, direction,
  592   * category, every, amountCents, varies, lastDate and nextDate, in the same order of items.
  593   */
  594  export function detectRecurring(data: DataSet, asOf: string): Recurring[] {
  595    const items = detectItems(data, asOf);
  596  
  597    // Return each result without the extra fields (days, ids)
  598    return items.map(item => ({
  599      name: item.name,
  600      direction: item.direction,
  601      category: item.category,
  602      every: item.every,
  603      amountCents: item.amountCents,
  604      varies: item.varies,
  605      lastDate: item.lastDate,
  606      nextDate: item.nextDate,
  607    }));
  608  }
  609  
  610  /**
  611   * All other spending over the window firstDate..asOf (both included), as a positive number of cents:
  612   * minus the sum of cashEffect (account type, amountCents, label or null) over the transactions in the
  613   * window that have a negative amountCents or are on a "credit" account, leaving out every
  614   * transaction whose id is in `recurringIds`. So card refunds reduce it, and income that doesn't
  615   * recur is not in it. If the result is below 0 it is 0. Never -0. Labels only through Object.hasOwn.
  616   */
  617  export function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
  618    let total = 0;
  619    for (const tx of data.transactions) {
  620      // Only include transactions in the window firstDate..asOf (both included)
  621      if (tx.date < firstDate || tx.date > asOf) continue;
  622      // Look up account once at the top of the loop body
  623      const account = data.accounts.find(a => a.id === tx.accountId);
  624      // Only include transactions with negative amountCents or on a "credit" account
  625      if (tx.amountCents >= 0 && (!account || account.type !== "credit")) continue;
  626      // Leave out transactions whose id is in recurringIds
  627      if (recurringIds.has(tx.id)) continue;
  628      // Get the label only through Object.hasOwn
  629      const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;
  630      const effect = cashEffect(account?.type, tx.amountCents, category);
  631      total += effect;
  632    }
  633    // If the result is below 0 it is 0. Never -0.
  634    return total < 0 ? -total : 0;
  635  }
  636  
  637  /**
  638   * Every expected payment and receipt with asOf < date <= until: for each item, one entry per date of
  639   * recurringDates(item, asOf, until), { date, name, direction, amountCents } and no other keys. Sorted
  640   * by date, then "in" before "out", then name (plain <).
  641   */
  642  function expectedItems(items: DetectedItem[], asOf: string, until: string): ExpectedItem[] {
  643    const result: ExpectedItem[] = [];
  644  
  645    for (const item of items) {
  646      const dates = recurringDates(item, asOf, until);
  647      for (const date of dates) {
  648        result.push({ date, name: item.name, direction: i
```

## Turn 5 (tool_calls)

### Thinking

Now I have a good understanding of the helper functions. Let me trace through the algorithm from the doc comment:

1. `{ firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today); month = today.slice(0, 7).`
2. `newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate, newestDate: null, spentCents: 0, budget: null }.`
3. `found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a paycheck look ended). ids = a Set of all ids of all items of found. spentCents = otherSpending(data, ids, firstDate, lastDate). No item of found with direction "in": budget is null.`
4. `saved = detectItems(savingsData(data), newestDate). items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items with date >= first and date <= last (when the newest data is from another month, limitItems also returns dates outside this one). committed = the sum of amountCents of kind "income" minus the sums of kinds "bill", "debt" and "savings".`
5. `leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids, first, the day before firstDate)).`
6. `days = dayNumber(lastDate) - dayNumber(firstDate) + 1; daysLeft = dayNumber(last) - dayNumber(firstDate) + 1; budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days; remainingCents = budgetCents - spentCents.`
7. `shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last))).`

Let me trace through the first test case:
- BASE = [...PAY, ...RENT, cafe()]
- PAY = series(["2026-01-09", "2026-01-23", "2026-02-06", "2026-02-20"], 200000, { merchant: "Employer", category: "income" })
- RENT = monthly("01", -120000, { merchant: "Landlord", category: "housing" }) = series(["2025-12-01", "2026-01-01", "2026-02-01"], -120000, { merchant: "Landlord", category: "housing" })
- cafe() = { date: "2026-02-24", cents: -500, merchant: "Cafe" }

Today = "2026-02-25"

Step 1:
- weekDates("2026-02-25") = { firstDate: "2026-02-23", lastDate: "2026-02-28" }
- monthBounds("2026-02-25") = { first: "2026-02-01", last: "2026-02-28" }
- month = "2026-02"

Step 2:
- newestDate = "2026-02-24" (the cafe transaction)

Step 3:
- found = detectItems(data, "2026-02-24")
- This should detect the recurring income (Employer) and recurring bills (Landlord)
- ids = Set of all ids of found items
- spentCents = otherSpending(data, ids, "2026-02-23", "2026-02-28")
- Since there's income, budget is not null

Step 4:
- saved = detectItems(savingsData(data), "2026-02-24")
- items = limitItems(data, found, saved, "2026-02-01", "2026-02-24", "2026-02-28")
- Filter items to only those with date >= first ("2026-02-01") and date <= last ("2026-02-28")
- committed = sum of income - sum of bills - sum of debt - sum of savings

Step 5:
- leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids, first, the day before firstDate))
- firstDate = "2026-02-23", first = "2026-02-01", so firstDate !== first
- Need to compute otherSpending(data, ids, "2026-02-01", "2026-02-22")

Step 6:
- days = dayNumber("2026-02-28") - dayNumber("2026-02-23") + 1 = 6
- daysLeft = dayNumber("2026-02-28") - dayNumber("2026-02-23") + 1 = 6
- budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days
- remainingCents = budgetCents - spentCents

Step 7:
- shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, "2026-02-01", "2026-02-28")))

Expected result:
- month: "2026-02"
- firstDate: "2026-02-23"
- lastDate: "2026-02-28"
- newestDate: "2026-02-24"
- spentCents: 500
- budget: {
    leftAtStartCents: 280000,
    daysLeft: 6,
    days: 6,
    budgetCents: 279996,
    remainingCents: 279496,
    shortfallCents: 0
  }

Let me verify:
- committed = 400000 (income from 2026-02-06 and 2026-02-20) - 120000 (rent from 2026-02-01) = 280000

Wait, let me check the limitItems logic more carefully. limitItems is called with:
- data, found, saved, first="2026-02-01", newestDate="2026-02-24", last="2026-02-28"

For each found item, it adds:
- Transactions from periodStart to asOf (first to newestDate): for the income item, this would be the 2026-02-06 and 2026-02-20 transactions
- Recurring dates from asOf to periodEnd (newestDate to last): for the income item, this would be dates after 2026-02-24 up to 2026-02-28

Then filter items to only those with date >= first and date <= last.

committed = income - bills - debt - savings

Let me now look at the test case more carefully to understand the expected values.

For the first test:
- leftAtStartCents: 280000
- daysLeft: 6
- days: 6
- budgetCents: 279996
- remainingCents: 279496
- shortfallCents: 0

So budgetCents = Math.floor(280000 / 6) * 6 = Math.floor(46666.67) * 6 = 46666 * 6 = 279996
remainingCents = 279996 - 500 = 279496

This checks out.

Now let me check the spending limit shortfall:
- shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last)))
- = Math.max(0, -(280000 - otherSpending(data, ids, "2026-02-01", "2026-02-28")))

otherSpending counts non-recurring spending in the month. With the cafe transaction at -500 on 2026-02-24, that's 500 cents.
- shortfallCents = Math.max(0, -(2

### Tool read_file

```
{"path":"packages/shared/src/weekly-budget.ts","start_line":84,"end_line":87}
```

→

```
   84  export function weeklyBudget(data: DataSet, today: string): WeeklyBudget {
   85    throw new Error("not implemented");
   86  }
   87  // FACTORY:END weekly-budget
[lines 84-87 of 87]
```

## Turn 6 (tool_calls)

### Thinking

Good, now I understand the structure. Let me write the implementation:

### Tool write_function

```
{"marker":"weekly-budget","code":"// FACTORY:BEGIN weekly-budget\n/**\n * The budget for the days of weekDates(today). data.labels holds effective labels. `today` is a\n * valid \"YYYY-MM-DD\" date. Changes none of its inputs; never reads the clock; throws nothing; no\n * number is -0.\n * 1. { firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today);\n *    month = today.slice(0, 7).\n * 2. newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate,\n *    newestDate: null, spentCents: 0, budget: null }.\n * 3. found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a\n *    paycheck look ended). ids = a Set of all ids of all items of found.\n *    spentCents = otherSpending(data, ids, firstDate, lastDate).\n *    No item of found with direction \"in\": budget is null.\n * 4. saved = detectItems(savingsData(data), newestDate).\n *    items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items\n *    with date >= first and date <= last (when the newest data is from another month, limitItems\n *    also returns dates outside this one).\n *    committed = the sum of amountCents of kind \"income\" minus the sums of kinds \"bill\", \"debt\"\n *    and \"savings\".\n * 5. leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids,\n *    first, the day before firstDate)).\n * 6. days = dayNumber(lastDate) - dayNumber(firstDate) + 1;\n *    daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;\n *    budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days;\n *    remainingCents = budgetCents - spentCents.\n * 7. shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last))).\n */\nexport function weeklyBudget(data: DataSet, today: string): WeeklyBudget {\n  // Step 1\n  const { firstDate, lastDate } = weekDates(today);\n  const { first, last } = monthBounds(today);\n  const month = today.slice(0, 7);\n\n  // Step 2: newestDate is the newest transaction date\n  const newestDate = data.transactions.length === 0\n    ? null\n    : data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0].date);\n\n  if (newestDate === null) {\n    return {\n      month,\n      firstDate,\n      lastDate,\n      newestDate: null,\n      spentCents: 0,\n      budget: null,\n    };\n  }\n\n  // Step 3\n  const found = detectItems(data, newestDate);\n  const ids = new Set<string>();\n  for (const item of found) {\n    for (const id of item.ids) {\n      ids.add(id);\n    }\n  }\n  const spentCents = otherSpending(data, ids, firstDate, lastDate);\n\n  // No item of found with direction \"in\": budget is null\n  const hasIncome = found.some(item => item.direction === \"in\");\n  if (!hasIncome) {\n    return {\n      month,\n      firstDate,\n      lastDate,\n      newestDate,\n      spentCents,\n      budget: null,\n    };\n  }\n\n  // Step 4\n  const saved = detectItems(savingsData(data), newestDate);\n  let items = limitItems(data, found, saved, first, newestDate, last);\n\n  // Keep ONLY the items with date >= first and date <= last\n  items = items.filter(item => item.date >= first && item.date <= last);\n\n  // committed = sum of income - sum of bills - sum of debt - sum of savings\n  let committed = 0;\n  for (const item of items) {\n    if (item.kind === \"income\") {\n      committed += item.amountCents;\n    } else if (item.kind === \"bill\" || item.kind === \"debt\" || item.kind === \"savings\") {\n      committed -= item.amountCents;\n    }\n  }\n\n  // Step 5\n  const dayBeforeFirst = dayDate(dayNumber(first) - 1);\n  const leftAtStartCents = committed - (firstDate === first\n    ? 0\n    : otherSpending(data, ids, first, dayBeforeFirst));\n\n  // Step 6\n  const days = dayNumber(lastDate) - dayNumber(firstDate) + 1;\n  const daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;\n  const budgetCents = Math.floor(Math.max(0, leftAtS
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 7 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. The write_function only wants the function itself, not the markers.

### Tool write_function

```
{"marker":"weekly-budget","code":"/**\n * The budget for the days of weekDates(today). data.labels holds effective labels. `today` is a\n * valid \"YYYY-MM-DD\" date. Changes none of its inputs; never reads the clock; throws nothing; no\n * number is -0.\n * 1. { firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today);\n *    month = today.slice(0, 7).\n * 2. newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate,\n *    newestDate: null, spentCents: 0, budget: null }.\n * 3. found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a\n *    paycheck look ended). ids = a Set of all ids of all items of found.\n *    spentCents = otherSpending(data, ids, firstDate, lastDate).\n *    No item of found with direction \"in\": budget is null.\n * 4. saved = detectItems(savingsData(data), newestDate).\n *    items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items\n *    with date >= first and date <= last (when the newest data is from another month, limitItems\n *    also returns dates outside this one).\n *    committed = the sum of amountCents of kind \"income\" minus the sums of kinds \"bill\", \"debt\"\n *    and \"savings\".\n * 5. leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids,\n *    first, the day before firstDate)).\n * 6. days = dayNumber(lastDate) - dayNumber(firstDate) + 1;\n *    daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;\n *    budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days;\n *    remainingCents = budgetCents - spentCents.\n * 7. shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last))).\n */\nexport function weeklyBudget(data: DataSet, today: string): WeeklyBudget {\n  // Step 1\n  const { firstDate, lastDate } = weekDates(today);\n  const { first, last } = monthBounds(today);\n  const month = today.slice(0, 7);\n\n  // Step 2: newestDate is the newest transaction date\n  const newestDate = data.transactions.length === 0\n    ? null\n    : data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0].date);\n\n  if (newestDate === null) {\n    return {\n      month,\n      firstDate,\n      lastDate,\n      newestDate: null,\n      spentCents: 0,\n      budget: null,\n    };\n  }\n\n  // Step 3\n  const found = detectItems(data, newestDate);\n  const ids = new Set<string>();\n  for (const item of found) {\n    for (const id of item.ids) {\n      ids.add(id);\n    }\n  }\n  const spentCents = otherSpending(data, ids, firstDate, lastDate);\n\n  // No item of found with direction \"in\": budget is null\n  const hasIncome = found.some(item => item.direction === \"in\");\n  if (!hasIncome) {\n    return {\n      month,\n      firstDate,\n      lastDate,\n      newestDate,\n      spentCents,\n      budget: null,\n    };\n  }\n\n  // Step 4\n  const saved = detectItems(savingsData(data), newestDate);\n  let items = limitItems(data, found, saved, first, newestDate, last);\n\n  // Keep ONLY the items with date >= first and date <= last\n  items = items.filter(item => item.date >= first && item.date <= last);\n\n  // committed = sum of income - sum of bills - sum of debt - sum of savings\n  let committed = 0;\n  for (const item of items) {\n    if (item.kind === \"income\") {\n      committed += item.amountCents;\n    } else if (item.kind === \"bill\" || item.kind === \"debt\" || item.kind === \"savings\") {\n      committed -= item.amountCents;\n    }\n  }\n\n  // Step 5\n  const dayBeforeFirst = dayDate(dayNumber(first) - 1);\n  const leftAtStartCents = committed - (firstDate === first\n    ? 0\n    : otherSpending(data, ids, first, dayBeforeFirst));\n\n  // Step 6\n  const days = dayNumber(lastDate) - dayNumber(firstDate) + 1;\n  const daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;\n  const budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days;\n
```

→

```
OK: wrote 122 lines between the weekly-budget markers; all functions written
```

## Stopped: every marker written
