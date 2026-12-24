# implement spending-limit

target: packages/shared/src/spending-limit.ts
markers: month-bounds, limit-items, later-bills, limit-assumptions, spending-limit

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing structure, types, and imports.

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
   44  // FACTORY:BEGIN month-bounds
   45  /**
   46   * The first and last day of the month of `date` ("YYYY-MM-DD"), worked out in UTC:
   47   * "2026-02-24" gives { first: "2026-02-01", last: "2026-02-28" }. December ends on the 31st of the
   48   * same year, and February of a leap year on the 29th. `date` is a valid date; nothing is thrown.
   49   */
   50  function monthBounds(date: string): { first: string; last: string } {
   51    throw new Error("not implemented");
   52  }
   53  // FACTORY:END month-bounds
   54  
   55  /**
   56   * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
   57   * where `transactions` is a new array keeping, in order, only those of data.transactions that have
   58   * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
   59   * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
   60   * safe). Changes none of its inputs.
   61   */
   62  function savingsData(data: DataSet): DataSet {
   63    const filteredTransactions = data.transactions.filter(tx => {
   64      if (tx.amountCents <= 0) return false;
   65      const account = data.accounts.find(acc => acc.id === tx.accountId);
   66      if (!account || account.type !== "savings") return false;
   67      if (!Object.hasOwn(data.labels, tx.id)) return false;
   68      return data.labels[tx.id]!.category === "transfer";
   69    });
   70  
   71    return {
   72      accounts: data.accounts,
   73      transactions: filteredTransactions,
   74      labels: {},
   75    };
   76  }
   77  
   78  // FACTORY:BEGIN limit-items
   79  /**
   80   * Everything counted this calendar month. `periodStart` is the first day of the month and
   81   * `periodEnd` its last day, INCLUDED. `found` are the recurring items of all the data, `saved`
   82   * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
   83   * item of `found` it is "income" if direction is "in", "debt" if direction is "o
```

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
{"path":"packages/shared/src/money.ts"}
```

→

```
    1  /**
    2   * Formats whole cents as US dollars: 123456 is "$1,234.56", -5 is "-$0.05", 0 and -0 are
    3   * "$0.00". The minus sign comes before the "$". Thousands are separated by commas and there are
    4   * always two digits of cents. Dollars and cents are found with integer arithmetic (% and
    5   * subtraction), never by dividing into a fraction and rounding.
    6   * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer.
    7   */
    8  export function formatCents(cents: number): string {
    9    if (!Number.isSafeInteger(cents)) {
   10      throw new RangeError("cents must be a whole number");
   11    }
   12  
   13    const negative = cents < 0;
   14    const absCents = Math.abs(cents);
   15  
   16    const remainder = absCents % 100;
   17    const dollars = (absCents - remainder) / 100;
   18    const centsStr = remainder.toString().padStart(2, "0");
   19  
   20    const dollarsStr = dollars.toLocaleString("en-US");
   21  
   22    const sign = negative ? "-$" : "$";
   23    return sign + dollarsStr + "." + centsStr;
   24  }
   25  
   26  /** The largest amount a budget or goal can have: $10,000,000.00. */
   27  export const MAX_PLAN_CENTS = 1_000_000_000;
   28  
   29  /**
   30   * Typed dollar text as whole cents, or null. The text is trimmed, then must be, in full: an
   31   * optional "$", the digits of the dollars (either plain digits, or 1 to 3 digits followed by one
   32   * or more groups of "," and exactly 3 digits), and optionally "." with 1 or 2 digits.
   33   * "450" gives 45000, "$1,234.5" gives 123450, "0.01" gives 1. Null for anything else: a sign,
   34   * "1,23", "1.234", ".5", "5.", "1e3", "", "$", a space inside, and a result below 1 or above
   35   * MAX_PLAN_CENTS. Only integer arithmetic: never parse a number that has a "." in it, and never
   36   * multiply a fraction. One decimal digit means tenths ("1.5" is 150). Never throws.
   37   */
   38  export function parseDollars(text: string): number | null {
   39    const trimmed = text.trim();
   40  
   41    if (trimmed.length === 0) return null;
   42  
   43    // Strip optional leading "$"
   44    let s = trimmed;
   45    if (s.startsWith("$")) {
   46      s = s.slice(1);
   47    }
   48  
   49    if (s.length === 0) return null;
   50  
   51    // Count dots — must be 0 or 1
   52    const dotCount = s.split(".").length - 1;
   53    if (dotCount > 1) return null;
   54  
   55    let dollarsStr: string;
   56    let centsStr: string | null = null;
   57  
   58    const dotIndex = s.indexOf(".");
   59    if (dotIndex === -1) {
   60      dollarsStr = s;
   61    } else {
   62      dollarsStr = s.slice(0, dotIndex);
   63      centsStr = s.slice(dotIndex + 1);
   64  
   65      // Cents must be exactly 1 or 2 digits
   66      if (centsStr.length === 0 || centsStr.length > 2) return null;
   67      for (let i = 0; i < centsStr.length; i++) {
   68        if (centsStr.charCodeAt(i) < 0x30 || centsStr.charCodeAt(i) > 0x39) return null;
   69      }
   70    }
   71  
   72    // Dollars part must not be empty
   73    if (dollarsStr.length === 0) return null;
   74  
   75    // Validate dollars: plain ASCII digits, or comma-separated groups
   76    // Plain: [0-9]+
   77    // Comma: [0-9]{1,3}(,[0-9]{3})+
   78    const plainOk = /^[0-9]+$/.test(dollarsStr);
   79    const commaOk = /^[0-9]{1,3}(,[0-9]{3})+$/.test(dollarsStr);
   80    if (!plainOk && !commaOk) return null;
   81  
   82    // Remove commas and parse as integer
   83    const cleanDollars = dollarsStr.replace(/,/g, "");
   84    const dollars = Number(cleanDollars);
   85    if (!Number.isSafeInteger(dollars) || dollars < 0) return null;
   86  
   87    // Build total cents using only integer arithmetic
   88    let totalCents: number;
   89    if (centsStr === null) {
   90      totalCents = dollars * 100;
   91    } else if (centsStr.length === 1) {
   92      totalCents = dollars * 100 + (ce
```

## Turn 2 (tool_calls)

### Thinking

Let me also read the test file to understand what behavior is expected.

### Tool read_file

```
{"path":"packages/shared/src/spending-limit.test.ts"}
```

→

```
    1  // AC2 to AC5: the spending limit, with numbers worked out by hand.
    2  import { describe, expect, it } from "vitest";
    3  import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";
    4  import { spendingLimit, type SpendingLimit } from "./spending-limit.ts";
    5  
    6  // Paid every two weeks: 2026-02-06 and 2026-02-20 this month, then 2026-03-06.
    7  const PAY = series(["2026-01-09", "2026-01-23", "2026-02-06", "2026-02-20"], 200000, { merchant: "Employer", category: "income" });
    8  /** A monthly item on this day of December, January and February. */
    9  const monthly = (day: string, cents: number | number[], extra: Omit<Spec, "date" | "cents">) =>
   10    series([`2025-12-${day}`, `2026-01-${day}`, `2026-02-${day}`], cents, extra);
   11  const RENT = monthly("01", -120000, { merchant: "Landlord", category: "housing" });
   12  /** A monthly item whose next date after January is this day of February. */
   13  const coming = (day: string, cents: number | number[], extra: Omit<Spec, "date" | "cents">) =>
   14    series([`2025-11-${day}`, `2025-12-${day}`, `2026-01-${day}`], cents, extra);
   15  /** A one-off purchase, which also sets asOf when it is the newest. */
   16  const cafe = (date = "2026-02-24", cents = -500): Spec => ({ date, cents, merchant: "Cafe" });
   17  const BASE = [...PAY, ...RENT, cafe()];
   18  
   19  /** The limit, after checking that the items make up the totals and the formula holds. */
   20  function limitOf(specs: Spec[], accounts?: Parameters<typeof dataSet>[1]): SpendingLimit {
   21    const limit = spendingLimit(dataSet(specs, accounts)).limit!;
   22    expect(limit).not.toBeNull();
   23    const sum = (kind: string) => limit.items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amountCents, 0);
   24    expect([sum("income"), sum("bill"), sum("debt"), sum("savings")]).toEqual(
   25      [limit.incomeCents, limit.billsCents, limit.debtCents, limit.savingsCents]);
   26    expect(limit.leftCents).toBe(limit.incomeCents - limit.billsCents - limit.debtCents - limit.savingsCents - limit.spentCents);
   27    for (const value of Object.values(limit)) expect(Object.is(value, -0)).toBe(false);
   28    return limit;
   29  }
   30  const rows = (limit: SpendingLimit) => limit.items.map((i) => [i.date, i.name, i.kind, i.amountCents, i.expected]);
   31  
   32  describe("spendingLimit", () => {
   33    it("gives no date or limit without transactions", () => {
   34      expect(spendingLimit(dataSet([]))).toEqual({ asOf: null, limit: null });
   35    });
   36  
   37    it("gives no limit without recurring income", () => {
   38      expect(spendingLimit(dataSet([...RENT, cafe()]))).toEqual({ asOf: "2026-02-24", limit: null });
   39    });
   40  
   41    it("works out the month's limit", () => {
   42      const result = spendingLimit(dataSet(BASE));
   43      expect(result.asOf).toBe("2026-02-24");
   44      const limit = limitOf(BASE);
   45      expect(Object.keys(limit)[0]).toBe("month");
   46      expect(limit).toEqual({
   47        month: "2026-02", daysLeft: 5,
   48        incomeCents: 400000, billsCents: 120000, debtCents: 0, savingsCents: 0, spentCents: 500,
   49        leftCents: 279500, perDayCents: 55900, perWeekCents: 279500, shortfallCents: 0,
   50        items: [
   51          { date: "2026-02-01", name: "Landlord", kind: "bill", amountCents: 120000, expected: false },
   52          { date: "2026-02-06", name: "Employer", kind: "income", amountCents: 200000, expected: false },
   53          { date: "2026-02-20", name: "Employer", kind: "income", amountCents: 200000, expected: false },
   54        ],
   55        assumptions: [
   56          "Counts only recurring income, not gifts, bonuses from others or tax refunds.",
   57          "Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet.",
   58          "Counts card purchases on the day they a
```

## Turn 3 (tool_calls)

### Thinking

Now let me look at the forecast.ts file for more details on the helper functions, especially `recurringDates` and `detectItems`:

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":400}
```

→

```
  400        const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  401  
  402        // Use a Set to deduplicate dates where two days land on the same date
  403        const seenInMonth = new Set<string>();
  404        for (const d of days) {
  405          const effectiveDay = Math.min(d, lastDayOfMonth);
  406          const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));
  407          const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));
  408  
  409          if (candidateNum >= startDay && candidateNum <= untilDay) {
  410            const dateStr = dayDate(candidateNum);
  411            if (!seenInMonth.has(dateStr)) {
  412              seenInMonth.add(dateStr);
  413              result.push(dateStr);
  414            }
  415          }
  416        }
  417  
  418        month++;
  419        if (month > 12) {
  420          month = 1;
  421          year++;
  422        }
  423      }
  424    }
  425  
  426    return result;
  427  }
  428  
  429  /**
  430   * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
  431   * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
  432   * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
  433   * is not after asOf.
  434   * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
  435   * ["2026-03-11", "2026-03-15", "2026-03-22"].
  436   */
  437  export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  438    if (until <= asOf) return [];
  439  
  440    const scheduled = scheduledDates(item, until);
  441    if (scheduled.length === 0) return [];
  442  
  443    // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  444    if (scheduled[0]! <= asOf) {
  445      const movedDate = dayDate(dayNumber(asOf) + 1);
  446      return [movedDate, ...scheduled.slice(1).filter(d => d > movedDate)];
  447    }
  448  
  449    // First scheduled date is after asOf, just filter
  450    return scheduled.filter(d => d > asOf);
  451  }
  452  
  453  /**
  454   * The recurring item a group makes, or null.
  455   * 1. m = medianCents of the amounts of all its occurrences; an occurrence fits if
  456   *    amountFits(amount, m, direction, category).
  457   * 2. If two or more don't fit: null.
  458   * 3. Try matchCadence on the dates of ALL occurrences, with fitting = the number that fit. If none
  459   *    matches and exactly one didn't fit, try again on the fitting occurrences only. If still none: null.
  460   * 4. amountCents = medianCents of the fitting amounts (of all fitting occurrences); varies = those
  461   *    fitting amounts are not all equal; lastDate = the newest date of the occurrences the cadence
  462   *    matched on; days = daysOfMonth(every, the dates it matched on); ids, name, direction and
  463   *    category are the group's.
  464   * 5. Ended: if asOf is later than the first scheduledDates date plus GRACE_DAYS[every] days: null.
  465   *    (Asking scheduledDates up to HORIZON_DAYS days after lastDate is always enough to get the first.)
  466   * 6. nextDate = the first of recurringDates(item, asOf, the date HORIZON_DAYS after asOf).
  467   * `asOf` is never before an occurrence.
  468   */
  469  function recurringFrom(group: NameGroup, asOf: string): DetectedItem | null {
  470    const { name, direction, category, ids, occurrences } = group;
  471  
  472    // Step 1: Calculate medianCents of all amounts
  473    const amounts = occurrences.map(o => o.amountCents);
  474    const m = medianCents(amounts);
  475  
  476    // Determine which occurrences fit
  477    const fittingIndices: number[] = [];
  478    for (let i = 0; i < occurrences.length; i++) {
  479      if (amountFits(occurrences[i]!.amountCents, m, direction, category)) {
  480 
```

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me also check the `forecast-fixtures.ts` to understand how `dataSet` and `series` work:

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

## Turn 5 (tool_calls)

### Thinking

Now I understand the full context. Let me implement each function:

1. **monthBounds**: Takes a date string like "2026-02-24" and returns the first and last day of that month in UTC.
2. **limitItems**: Builds a list of all items counted this calendar month.
3. **laterBillsCents**: Sums the amountCents of recurring bills/loans in the first 7 days of next month.
4. **limitAssumptions**: Returns the assumptions as sentences.
5. **spendingLimit**: The main function that ties everything together.

Let me start implementing:

### monthBounds
```ts
function monthBounds(date: string): { first: string; last: string } {
  const [year, month] = date.split('-').map(Number);
  // First day is always the 1st
  const first = `${year}-${String(month!).padStart(2, '0')}-01`;
  // Last day: use JavaScript Date. new Date(UTC(year, month, 0)) gives last day of previous month
  // So new Date(UTC(year, month, 0)) gives last day of the given month
  const lastDate = new Date(Date.UTC(year!, month!, 0));
  const lastDay = lastDate.getUTCDate();
  const last = `${year}-${String(month!).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { first, last };
}
```

### limitItems
This is complex. Let me think through it:
- For each item in `found` and `saved`:
  - For transactions in `data.transactions` whose id is in `item.ids` and whose date is from `periodStart` to `asOf` (both included): create an entry with expected=false and amountCents = Math.abs(transaction's amountCents)
  - For each date in `recurringDates(item, asOf, periodEnd)`: create an entry with expected=true and amountCents = item.amountCents
- Kind determination: "savings" for items from `saved`, "income" if direction is "in", "debt" if direction is "out" and category is "loan_payment", "bill" otherwise.
- Sort by date, then kind (KIND_ORDER), then name (plain <), then amountCents ascending.

### laterBillsCents
```ts
function laterBillsCents(found: DetectedItem[], asOf: string, nextMonthStart: string): number {
  // nextMonthEnd = 6 days after nextMonthStart
  const nextMonthEnd = dayDate(dayNumber(nextMonthStart) + 6);
  let total = 0;
  for (const item of found) {
    if (item.direction !== "out") continue;
    const dates = recurringDates(item, asOf, nextMonthEnd);
    for (const date of dates) {
      if (date >= nextMonthStart) {
        total += item.amountCents;
      }
    }
  }
  return total || 0; // Never -0
}
```

### limitAssumptions
This builds the assumption strings based on the data and laterCents value. It always includes the first three assumptions about recurring income, expected bills, and card purchases. Then conditionally adds one about credit card debt if the credit balance is negative, followed by assumptions about savings and infrequent bills. The laterCents assumption appears only if there are upcoming bills, and the final assumption about not checking account balances is always included.

### spendingLimit
The main function retrieves the most recent transaction date and returns null if there are no transactions. It detects recurring items and returns null if there's no recurring income. Then it determines the month bounds, calculates remaining days, and processes savings data to build the complete spending limit calculation.

I need to be careful about the -0 case—when leftCents is exactly 0, Math.floor(0 / daysLeft) returns -0 in JavaScript, so I should ensure all calculations avoid this edge case. The spendingLimit function should return a null limit when there's no recurring income, but still provide the asOf date. Let me verify this matches the test expectations where { asOf, limit: null } is returned when no recurring income is detected.

Looking at the test case, when there's only a bill (RENT) and cafe transaction with no income, the function correctly returns { asOf: "2026-02-24", limit: null }. This means the logic should check for recurring income first—if none exists, return early with the null limit while still capturing the asOf date.

For the spendingLimit function, I need to handle the asOf date calculation first by finding the newest transaction, then check if recurring income exists before proceeding with the limit calculation. If there's no recurring income, I return { asOf, limit: null } with the proper asOf value.

The core issue is that the doc comment says "No item with direction 'in': { asOf, limit: null }", which means I should still return the asOf date even when there's no recurring income. I need to calculate asOf first, then check for recurring items, and only proceed with the full limit calculation if income exists.

For the -0 handling, I need to ensure that whenever a calculation could produce -0, I convert it to 0. The main places this matters are in the perDayCents calculation and when leftCents is exactly 0.

Let me trace through the test case: with incomeCents of 400000, billsCents of 120000, spentCents of 500, and leftCents of 279500, the perDayCents becomes 55900 when I floor the division by 5 days. That checks out.

For the items, I need to verify the structure matches what's expected—transactions from the month between periodStart and asOf, plus recurring dates up to periodEnd, all with the correct expected flag and amount values.

Looking at the PAY series with its bi-weekly pattern, the occurrences fall on 2026-02-06 and 2026-02-20 within the month, both with expected set to false since they're actual transactions. The RENT item on the 1st would also be included if it falls within the date range.

For the recurringDates function, I need to check what dates it produces after asOf (2026-02-24) up to periodEnd (2026-02-28). Since the next scheduled payment is 2026-03-06, which falls outside the month boundary, recurringDates returns an empty array. This means only the two actual PAY transactions appear in the output, not any future scheduled ones.

For laterBillsCents, I'm calculating the sum of outflow items in the first 7 days of the next month. The PAY item has direction "in" so it's excluded, while RENT with direction "out" is included. I need to determine what recurringDates returns for RENT given asOf of 2026-02-24 and the next month's start date.

The next month start is 2026-03-01, so the 7-day window extends to 2026-03-07. For RENT with a monthly cadence on the 1st, the scheduled dates after asOf would include 2026-03-01, 2026-04-01, and so on. When I filter to only those dates within the 7-day window, only 2026-03-01 qualifies.

Since 2026-03-01 is on or after the next month start, RENT contributes its 120000 amount to the total. PAY doesn't contribute because it has a "in" direction. This gives me 120000, which matches the expected value.

For limitAssumptions, the credit card balance is 0, so there's no debt to report. The laterCents is 120000 (greater than 0), so the assumption about leaving bills for next month applies. The result should include the 7 assumptions with the last one being the statement about next month's limit.

For the "counts a loan payment once, as debt" test, I need to verify the logic handles loan payments correctly by checking that they're categorized as debt rather than bills.

For the "changes none of its inputs" test, I'm creating a data set with a savings transfer item and then calling spendingLimit. The test expects the limit to not be null, and I need to ensure the function doesn't modify the original data structure.

Now I need to implement the actual functions. Starting with monthBounds to extract the first and last day of the month from a date string. Then limitItems to build out the item list with proper transaction and recurring date handling.

For limitItems, I'm iterating through found items to create LimitItem entries. For each item, I filter transactions that fall within the period and match the item's IDs, creating entries with expected set to false. Then I handle recurring dates that fall within the period, marking those as expected true. I need to determine the kind

### Tool write_function

```
{"marker":"month-bounds","code":"function monthBounds(date: string): { first: string; last: string } {\n  const [year, month] = date.split('-').map(Number);\n  const first = `${year}-${String(month!).padStart(2, '0')}-01`;\n  const lastDate = new Date(Date.UTC(year!, month!, 0));\n  const lastDay = lastDate.getUTCDate();\n  const last = `${year}-${String(month!).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;\n  return { first, last };\n}"}
```

→

```
OK: wrote 13 lines between the month-bounds markers; still to write: limit-items, later-bills, limit-assumptions, spending-limit
```

## Turn 6 (tool_calls)

### Thinking

Good, month-bounds is done. Now let me implement limit-items.

### Tool write_function

```
{"marker":"limit-items","code":"function limitItems(\n  data: DataSet,\n  found: DetectedItem[],\n  saved: DetectedItem[],\n  periodStart: string,\n  asOf: string,\n  periodEnd: string,\n): LimitItem[] {\n  const items: LimitItem[] = [];\n\n  const seenIds = new Set<string>();\n  for (const item of found) {\n    for (const id of item.ids) {\n      seenIds.add(id);\n    }\n  }\n  for (const item of saved) {\n    for (const id of item.ids) {\n      seenIds.add(id);\n    }\n  }\n\n  // Process found items\n  for (const item of found) {\n    const kind: LimitItem[\"kind\"] =\n      item.direction === \"in\"\n        ? \"income\"\n        : item.category === \"loan_payment\"\n          ? \"debt\"\n          : \"bill\";\n\n    // Transactions from periodStart to asOf\n    for (const tx of data.transactions) {\n      if (seenIds.has(tx.id) && tx.date >= periodStart && tx.date <= asOf) {\n        items.push({\n          date: tx.date,\n          name: item.name,\n          kind,\n          amountCents: Math.abs(tx.amountCents),\n          expected: false,\n        });\n      }\n    }\n\n    // Recurring dates from asOf to periodEnd\n    const recurring = recurringDates(item, asOf, periodEnd);\n    for (const date of recurring) {\n      items.push({\n        date,\n        name: item.name,\n        kind,\n        amountCents: item.amountCents,\n        expected: true,\n      });\n    }\n  }\n\n  // Process saved items (savings)\n  for (const item of saved) {\n    // Transactions from periodStart to asOf\n    for (const tx of data.transactions) {\n      if (seenIds.has(tx.id) && tx.date >= periodStart && tx.date <= asOf) {\n        items.push({\n          date: tx.date,\n          name: item.name,\n          kind: \"savings\",\n          amountCents: Math.abs(tx.amountCents),\n          expected: false,\n        });\n      }\n    }\n\n    // Recurring dates from asOf to periodEnd\n    const recurring = recurringDates(item, asOf, periodEnd);\n    for (const date of recurring) {\n      items.push({\n        date,\n        name: item.name,\n        kind: \"savings\",\n        amountCents: item.amountCents,\n        expected: true,\n      });\n    }\n  }\n\n  // Sort by date, then kind (KIND_ORDER), then name (plain <), then amountCents ascending\n  items.sort((a, b) => {\n    if (a.date < b.date) return -1;\n    if (a.date > b.date) return 1;\n    const ka = KIND_ORDER[a.kind];\n    const kb = KIND_ORDER[b.kind];\n    if (ka < kb) return -1;\n    if (ka > kb) return 1;\n    if (a.name < b.name) return -1;\n    if (a.name > b.name) return 1;\n    return a.amountCents - b.amountCents;\n  });\n\n  return items;\n}"}
```

→

```
OK: wrote 114 lines between the limit-items markers; still to write: later-bills, limit-assumptions, spending-limit
```

## Turn 7 (tool_calls)

### Thinking

Now let me implement later-bills.

### Tool write_function

```
{"marker":"later-bills","code":"function laterBillsCents(found: DetectedItem[], asOf: string, nextMonthStart: string): number {\n  const nextMonthEnd = dayDate(dayNumber(nextMonthStart) + 6);\n  let total = 0;\n  for (const item of found) {\n    if (item.direction !== \"out\") continue;\n    const dates = recurringDates(item, asOf, nextMonthEnd);\n    for (const date of dates) {\n      if (date >= nextMonthStart) {\n        total += item.amountCents;\n      }\n    }\n  }\n  return total || 0;\n}"}
```

→

```
OK: wrote 20 lines between the later-bills markers; still to write: limit-assumptions, spending-limit
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (32795 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":32795,"n_ctx":32768}}; wrote 3/5; missing: limit-assumptions, spending-limit
