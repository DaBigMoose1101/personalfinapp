# implement spending-limit-1

target: packages/shared/src/spending-limit.ts
markers: main-income, savings-data, limit-items

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be implemented:

1. **mainIncome**: Find the income item with the largest amountCents among items with direction "in". Tie-breaking: earlier nextDate, then smaller name (plain `<`). Returns null if no "in" item.

2. **savingsData**: Filter transactions to keep only those with:
   - Positive amountCents
   - On an account whose type is "savings"
   - Whose label is "transfer" (check Object.hasOwn(data.labels, id) before accessing)
   Returns a new DataSet with filtered transactions.

3. **limitItems**: Create entries for all items (found and saved) with their transactions and recurring dates. Need to:
   - Determine kind for each item
   - Get transactions for each item within the period
   - Get recurring dates for each item
   - Sort by date, kind (KIND_ORDER), name (plain <), amountCents ascending

Let me first read the target file to see what's already there and what imports/types are available.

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

Let me understand the three functions I need to implement:

1. **mainIncome**: Find the income item with the largest amountCents among items with direction "in". Tie-breaking: earlier nextDate, then smaller name (plain `<`). Returns null if no "in" item.

2. **savingsData**: Filter transactions to keep only those with:
   - Positive amountCents
   - On an account whose type is "savings"
   - Whose label is "transfer" (check Object.hasOwn(data.labels, id) before accessing)
   Returns a new DataSet with filtered transactions.

3. **limitItems**: Create entries for all items (found and saved) with their transactions and recurring dates. Need to:
   - Determine kind for each item
   - Get transactions for each item within the period
   - Get recurring dates for each item
   - Sort by date, kind (KIND_ORDER), name (plain <), amountCents ascending

Let me also check the helper functions mentioned in the brief:
- `recurringDates(item: DetectedItem, asOf, until): string[]` - dates after asOf up to until
- `dayNumber(date): number` - returns a number for a date
- `dayDate(number): string` - returns a date string for a number

I need to understand how to get "the day before nextPayday". I can use `dayNumber(nextPayday) - 1` and then `dayDate(result)`.

Let me now implement each function:

### mainIncome
```typescript
function mainIncome(found: DetectedItem[]): DetectedItem | null {
  const incomeItems = found.filter(item => item.direction === "in");
  if (incomeItems.length === 0) return null;
  
  return incomeItems.reduce((best, current) => {
    if (current.amountCents > best.amountCents) return current;
    if (current.amountCents < best.amountCents) return best;
    // Tie: earlier nextDate
    if (current.nextDate < best.nextDate) return current;
    if (current.nextDate > best.nextDate) return best;
    // Tie: smaller name
    if (current.name < best.name) return current;
    return best;
  });
}
```

### savingsData
```typescript
function savingsData(data: DataSet): DataSet {
  const filteredTransactions = data.transactions.filter(tx => {
    if (tx.amountCents <= 0) return false;
    const account = data.accounts.find(acc => acc.id === tx.accountId);
    if (!account || account.type !== "savings") return false;
    if (!Object.hasOwn(data.labels, tx.id)) return false;
    return data.labels[tx.id]?.category === "transfer";
  });
  
  return {
    accounts: data.accounts,
    transactions: filteredTransactions,
    labels: {}
  };
}
```

### limitItems
Now I need to build entries for each item by combining actual transactions within the period with expected recurring dates. For each item, I'll collect its transactions between periodStart and asOf, then add recurring dates from asOf up to the day before nextPayday. Each entry gets the item's name, kind, and the appropriate amount (actual transaction amount or the item's amountCents for recurring entries), then sort everything by date, kind, name, and amount.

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

## Turn 3 (tool_calls)

### Thinking

Let me continue reading the forecast.ts file to see the `recurringDates` function and other relevant helpers.

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":400,"end_line":550}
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

Good, I can see the `recurringDates` function. Now let me check the `otherSpending` function and the DataSet type to understand the full picture.

### Tool grep

```
{"pattern":"export function otherSpending","path":"packages/shared/src"}
```

→

```
packages/shared/src/forecast.ts:617: export function otherSpending(data: DataSet, recurringIds: Set<string>, firstDate: string, asOf: string): number {
```

## Turn 5 (tool_calls)

### Thinking

Now I have a good understanding. Let me implement the three functions:

1. **mainIncome**: Filter items with direction "in", find the one with largest amountCents, tie-break by earlier nextDate, then smaller name (plain <).

2. **savingsData**: Filter transactions that have positive amountCents, are on a savings account, and whose label category is "transfer". Use Object.hasOwn to safely check labels.

3. **limitItems**: Create LimitItem entries for each item (found and saved). For each item:
   - Get transactions from data.transactions whose id is in item.ids and date is between periodStart and asOf (inclusive)
   - Get recurring dates from recurringDates(item, asOf, day before nextPayday)
   - Sort all entries by date, kind (KIND_ORDER), name (plain <), amountCents ascending

Let me write the implementations:

### Reply

Now I have all the context I need. Let me implement the three functions:

### Tool write_function

```
{"marker":"main-income","code":"function mainIncome(found: DetectedItem[]): DetectedItem | null {\n  const incomeItems = found.filter(item => item.direction === \"in\");\n  if (incomeItems.length === 0) return null;\n\n  return incomeItems.reduce((best, current) => {\n    if (current.amountCents > best.amountCents) return current;\n    if (current.amountCents < best.amountCents) return best;\n    // Tie: earlier nextDate\n    if (current.nextDate < best.nextDate) return current;\n    if (current.nextDate > best.nextDate) return best;\n    // Tie: smaller name (plain <)\n    if (current.name < best.name) return current;\n    return best;\n  });\n}"}
```

→

```
OK: wrote 20 lines between the main-income markers; still to write: savings-data, limit-items
```

### Tool write_function

```
{"marker":"savings-data","code":"function savingsData(data: DataSet): DataSet {\n  const filteredTransactions = data.transactions.filter(tx => {\n    if (tx.amountCents <= 0) return false;\n    const account = data.accounts.find(acc => acc.id === tx.accountId);\n    if (!account || account.type !== \"savings\") return false;\n    if (!Object.hasOwn(data.labels, tx.id)) return false;\n    return data.labels[tx.id]!.category === \"transfer\";\n  });\n\n  return {\n    accounts: data.accounts,\n    transactions: filteredTransactions,\n    labels: {},\n  };\n}"}
```

→

```
OK: wrote 22 lines between the savings-data markers; still to write: limit-items
```

### Tool write_function

```
{"marker":"limit-items","code":"function limitItems(\n  data: DataSet,\n  found: DetectedItem[],\n  saved: DetectedItem[],\n  periodStart: string,\n  asOf: string,\n  nextPayday: string,\n): LimitItem[] {\n  const items: LimitItem[] = [];\n\n  // Helper to determine kind for a found item\n  const getFoundKind = (item: DetectedItem): LimitItem[\"kind\"] => {\n    if (item.direction === \"in\") return \"income\";\n    if (item.direction === \"out\" && item.category === \"loan_payment\") return \"debt\";\n    return \"bill\";\n  };\n\n  // Helper to add entries for an item\n  const addItemEntries = (item: DetectedItem, kind: LimitItem[\"kind\"]) => {\n    // Transactions in the period (periodStart to asOf, both inclusive)\n    for (const tx of data.transactions) {\n      if (item.ids.includes(tx.id) && tx.date >= periodStart && tx.date <= asOf) {\n        items.push({\n          date: tx.date,\n          name: item.name,\n          kind,\n          amountCents: Math.abs(tx.amountCents),\n          expected: false,\n        });\n      }\n    }\n\n    // Recurring dates after asOf up to the day before nextPayday\n    const dayBeforeNextPayday = dayDate(dayNumber(nextPayday) - 1);\n    const recurring = recurringDates(item, asOf, dayBeforeNextPayday);\n    for (const date of recurring) {\n      items.push({\n        date,\n        name: item.name,\n        kind,\n        amountCents: item.amountCents,\n        expected: true,\n      });\n    }\n  };\n\n  // Process found items\n  for (const item of found) {\n    const kind = getFoundKind(item);\n    addItemEntries(item, kind);\n  }\n\n  // Process saved items (all are \"savings\" kind)\n  for (const item of saved) {\n    addItemEntries(item, \"savings\");\n  }\n\n  // Sort by date, kind (KIND_ORDER), name (plain <), amountCents ascending\n  items.sort((a, b) => {\n    if (a.date < b.date) return -1;\n    if (a.date > b.date) return 1;\n    const kindCompare = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];\n    if (kindCompare !== 0) return kindCompare;\n    if (a.name < b.name) return -1;\n    if (a.name > b.name) return 1;\n    return a.amountCents - b.amountCents;\n  });\n\n  return items;\n}"}
```

→

```
OK: wrote 84 lines between the limit-items markers; all functions written
```

## Stopped: every marker written
