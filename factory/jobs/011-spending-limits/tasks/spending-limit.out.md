# implement spending-limit

target: packages/shared/src/spending-limit.ts
markers: main-income, savings-data, limit-items, later-bills, limit-assumptions, spending-limit

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the necessary context files to understand the types and helpers I'll need.

### Tool read_file

```
{"path":"packages/shared/src/spending-limit.ts"}
```

→

```
    1  // How much is left to spend per day and per week until the next payday, following the "Spending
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
   20    /** Name of the income that sets the pay period (bank text). */
   21    payer: string;
   22    /** Its last payday. */
   23    periodStart: string;
   24    /** Not part of the period. */
   25    nextPayday: string;
   26    /** nextPayday - asOf, at least 1. */
   27    daysLeft: number;
   28    incomeCents: number;
   29    billsCents: number;
   30    debtCents: number;
   31    savingsCents: number;
   32    spentCents: number;
   33    /** May be negative. */
   34    leftCents: number;
   35    /** The next three are all at least 0. */
   36    perDayCents: number;
   37    perWeekCents: number;
   38    shortfallCents: number;
   39    items: LimitItem[];
   40    assumptions: string[];
   41  };
   42  /** `limit` is null without recurring income. */
   43  export type SpendingLimitResult = { asOf: string | null; limit: SpendingLimit | null };
   44  
   45  /** The order of items with the same date. */
   46  const KIND_ORDER: Record<LimitItem["kind"], number> = { income: 0, bill: 1, debt: 2, savings: 3 };
   47  
   48  // FACTORY:BEGIN main-income
   49  /**
   50   * The income that sets the pay period: of the items with direction "in", the one with the largest
   51   * amountCents; a tie goes to the earlier nextDate, then the smaller name (plain <, not
   52   * localeCompare). null if there is no "in" item. `found` may be in any order and is not changed.
   53   */
   54  function mainIncome(found: DetectedItem[]): DetectedItem | null {
   55    throw new Error("not implemented");
   56  }
   57  // FACTORY:END main-income
   58  
   59  // FACTORY:BEGIN savings-data
   60  /**
   61   * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
   62   * where `transactions` is a new array keeping, in order, only those of data.transactions that have
   63   * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
   64   * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
   65   * safe). Changes none of its inputs.
   66   */
   67  function savingsData(data: DataSet): DataSet {
   68    throw new Error("not implemented");
   69  }
   70  // FACTORY:END savings-data
   71  
   72  // FACTORY:BEGIN limit-items
   73  /**
   74   * Everything counted this pay period. `found` are the recurring items of all the data, `saved`
   75   * those of savingsData(data). The kind of an item is "savings" for every item of `saved`; for an
   76   * item of `found` it is "income" if direction is "in", "debt" if direction is "out" and category is
   77   * "loan_payment", and "bill" for any other "out". Each item gives, with its name and kind:
   78   * - one entry with expected false per transaction of data.transactions whose id is in item.ids
   79   *   and whose date is from periodStart to asOf, both included: that transaction's date and
   80   *   Math.abs(amountCents) (not the item's usual amount);
   81   * - one entry with expected true per date of recurringDates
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
{"path":"packages/shared/src/reports.ts"}
```

→

```
    1  // The finished numbers behind the read tools. Pure functions; no zod at run time.
    2  // Every money value is a string from formatCents, summed in integer cents first. Text from banks
    3  // and merchants is cleaned with cleanBankText and appears only inside an `untrusted` object.
    4  import type { CashFlowInput, CategoriesInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
    5  import { cleanBankText } from "./bank-text.ts";
    6  import { CATEGORIES } from "./categories.ts";
    7  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    8  import { cashForecast, type Cadence, type CashForecast, type Direction } from "./forecast.ts";
    9  import { cleanMerchant, merchantChoices, type LabelSources } from "./labels.ts";
   10  import { formatCents } from "./money.ts";
   11  import { spendingLimit, type LimitItem } from "./spending-limit.ts";
   12  import type { Account, Category, Label, Transaction } from "./schemas.ts";
   13  
   14  export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
   15  
   16  /** An input that is well formed but names something that doesn't exist. */
   17  export class ReportInputError extends Error {
   18    override name = "ReportInputError";
   19  }
   20  
   21  export type Totals = { in: string; out: string; net: string };
   22  
   23  export type AccountsReport = {
   24    totals: { cash: string; owed: string; net: string };
   25    transactionDates: { from: string; to: string } | null;
   26    accounts: {
   27      id: string;
   28      type: Account["type"];
   29      balance: string;
   30      creditLimit: string | null;
   31      untrusted: { name: string; institution: string };
   32    }[];
   33  };
   34  
   35  export type TransactionRow = {
   36    id: string;
   37    date: string;
   38    accountId: string;
   39    amount: string;
   40    category: Category | null;
   41    pending: boolean;
   42    untrusted: { merchant: string | null; description: string };
   43  };
   44  
   45  export type TransactionsReport = {
   46    total: number;
   47    totals: Totals;
   48    nextOffset: number | null;
   49    transactions: TransactionRow[];
   50  };
   51  
   52  export type CashFlowReport = {
   53    totals: Totals;
   54    earlierMonths: number;
   55    months: ({ month: string } & Totals)[];
   56  };
   57  
   58  /** A group has `category` or `untrusted`, never both. */
   59  export type Group = {
   60    category?: Category | null;
   61    untrusted?: { merchant: string | null };
   62    amount: string;
   63    share: string | null;
   64    count: number;
   65  };
   66  
   67  export type Side = { groups: Group[]; rest: { groups: number; count: number; amount: string } | null };
   68  
   69  export type MoneyFlowReport = {
   70    period: { from: string; to: string } | null;
   71    totals: Totals;
   72    comesFrom: Side;
   73    goesTo: Side;
   74  };
   75  
   76  /** One month's spending by category. `total` and each amount are formatCents strings. */
   77  export type MonthlySpending = { month: string; total: string; groups: Group[] };
   78  
   79  export type CategoriesReport = {
   80    builtIn: Category[];
   81    /** The categories the user created. */
   82    yours: Category[];
   83    totalMerchants: number;
   84    merchants: {
   85      use: Category | null;
   86      conflicting: boolean;
   87      rule: Category | null;
   88      yourChoices: { category: Category; count: number }[];
   89      untrusted: { merchant: string };
   90    }[];
   91  };
   92  
   93  /** The cash forecast as the agent sees it: money as text, names only inside `untrusted`. */
   94  export type ForecastReport = {
   95    asOf: string | null;
   96    unavailable: CashForecast["unavailable"];
   97    recurring: {
   98      direction: Direction;
   99      category: Category | null;
  100      every: Cadence;
  101      amount: 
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
    6  // Paid every two weeks; the last payday is 2026-02-20 and the next one 2026-03-06.
    7  const PAY = series(["2026-01-09", "2026-01-23", "2026-02-06", "2026-02-20"], 200000, { merchant: "Employer", category: "income" });
    8  /** A monthly item on this day of December, January and February. */
    9  const monthly = (day: string, cents: number | number[], extra: Omit<Spec, "date" | "cents">) =>
   10    series([`2025-12-${day}`, `2026-01-${day}`, `2026-02-${day}`], cents, extra);
   11  const RENT = monthly("01", -120000, { merchant: "Landlord", category: "housing" });
   12  /** A one-off purchase, which also sets asOf when it is the newest. */
   13  const cafe = (date = "2026-02-24", cents = -500): Spec => ({ date, cents, merchant: "Cafe" });
   14  const BASE = [...PAY, ...RENT, cafe()];
   15  
   16  /** The limit, after checking that the items make up the totals and the formula holds. */
   17  function limitOf(specs: Spec[], accounts?: Parameters<typeof dataSet>[1]): SpendingLimit {
   18    const limit = spendingLimit(dataSet(specs, accounts)).limit!;
   19    expect(limit).not.toBeNull();
   20    const sum = (kind: string) => limit.items.filter((i) => i.kind === kind).reduce((s, i) => s + i.amountCents, 0);
   21    expect([sum("income"), sum("bill"), sum("debt"), sum("savings")]).toEqual(
   22      [limit.incomeCents, limit.billsCents, limit.debtCents, limit.savingsCents]);
   23    expect(limit.leftCents).toBe(limit.incomeCents - limit.billsCents - limit.debtCents - limit.savingsCents - limit.spentCents);
   24    for (const value of Object.values(limit)) expect(Object.is(value, -0)).toBe(false);
   25    return limit;
   26  }
   27  const rows = (limit: SpendingLimit) => limit.items.map((i) => [i.date, i.name, i.kind, i.amountCents, i.expected]);
   28  
   29  describe("spendingLimit", () => {
   30    it("gives no date or limit without transactions", () => {
   31      expect(spendingLimit(dataSet([]))).toEqual({ asOf: null, limit: null });
   32    });
   33  
   34    it("gives no limit without recurring income", () => {
   35      expect(spendingLimit(dataSet([...RENT, cafe()]))).toEqual({ asOf: "2026-02-24", limit: null });
   36    });
   37  
   38    it("works out a normal limit", () => {
   39      const result = spendingLimit(dataSet(BASE));
   40      expect(result.asOf).toBe("2026-02-24");
   41      expect(limitOf(BASE)).toEqual({
   42        payer: "Employer", periodStart: "2026-02-20", nextPayday: "2026-03-06", daysLeft: 10,
   43        incomeCents: 200000, billsCents: 120000, debtCents: 0, savingsCents: 0, spentCents: 500,
   44        leftCents: 79500, perDayCents: 7950, perWeekCents: 55650, shortfallCents: 0,
   45        items: [
   46          { date: "2026-02-20", name: "Employer", kind: "income", amountCents: 200000, expected: false },
   47          { date: "2026-03-01", name: "Landlord", kind: "bill", amountCents: 120000, expected: true },
   48        ],
   49        assumptions: [
   50          "Counts only recurring income, not gifts, bonuses from others or tax refunds.",
   51          "Expects bills and income still to come at their usual amounts.",
   52          "Counts card purchases on the day they are made, so card payments aren't taken off.",
   53          "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.",
   54          "Doesn't look at your account balances.",
   55        ],
   56      });
   57    });
   58  
   59    it("shows the shortfall and a limit of zero when too much is committed", () => {
   60      const limit = limitOf([...BASE, { date: "2026-02-22", cents: -100000, merchant: "Dentist" }]);
   61      ex
```

## Turn 2 (tool_calls)

### Thinking

Let me also read the rest of the forecast.ts file to understand the helper functions better, particularly `recurringDates` and `otherSpending`.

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

### Tool read_file

```
{"path":"packages/shared/src/spending-limit.test.ts","start_line":244}
```

→

```

[lines 244-243 of 243]
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (33660 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":33660,"n_ctx":32768}}
