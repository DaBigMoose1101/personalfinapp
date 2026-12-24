# implement spending-limit-2

target: packages/shared/src/spending-limit.ts
markers: limit-assumptions, spending-limit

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
   51    const [year, month] = date.split('-').map(Number);
   52    const first = `${year}-${String(month!).padStart(2, '0')}-01`;
   53    const lastDate = new Date(Date.UTC(year!, month!, 0));
   54    const lastDay = lastDate.getUTCDate();
   55    const last = `${year}-${String(month!).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
   56    return { first, last };
   57  }
   58  // FACTORY:END month-bounds
   59  
   60  /**
   61   * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
   62   * where `transactions` is a new array keeping, in order, only those of data.transactions that have
   63   * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
   64   * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
   65   * safe). Changes none of its inputs.
   66   */
   67  function savingsData(data: DataSet): DataSet {
   68    const filteredTransactions = data.transactions.filter(tx => {
   69      if (tx.amountCents <= 0) return false;
   70      const account = data.accounts.find(acc => acc.id === tx.accountId);
   71      if (!account || account.type !== "savings") return false;
   72      if (!Object.hasOwn(data.labels, tx.id)) return false;
   73      return data.labels[tx.id]!.category === "transfer";
   74    });
   75  
   76    return {
   77      accounts: data.accounts,
   78      transactions: filteredTransactions,
   79      labels: {},
   80    };
   81  }
   82  
   83  // FACTORY:BEGIN limit-items
   84  /**
   85   * Everything counted this calendar month. `periodS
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

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture of what needs to be implemented. Let me analyze the two functions:

1. **limitAssumptions(data: DataSet, laterCents: number): string[]**
   - Returns an array of assumption sentences
   - Sentences 1, 2, 3 are always present
   - Sentence 4 (credit card debt) is only present if credit account balances sum to less than 0
   - Sentence 5 is always present
   - Sentence 6 is always present
   - Sentence 7 (later bills) is only present if laterCents > 0
   - Sentence 8 is always present

2. **spendingLimit(data: DataSet): SpendingLimitResult**
   - Step 1: asOf is the newest transaction date. No transactions → { asOf: null, limit: null }
   - Step 2: found = detectItems(data, asOf). No item with direction "in" → { asOf, limit: null }
   - Step 3: { first, last } = monthBounds(asOf); month = asOf.slice(0, 7); daysLeft = dayNumber(last) - dayNumber(asOf) + 1
   - Step 4: saved = detectItems(savingsData(data), asOf)
   - Step 5: items = limitItems(data, found, saved, first, asOf, last)
   - Step 6: incomeCents, billsCents, debtCents, savingsCents are sums by kind. spentCents = otherSpending(data, ids of all items of found, first, asOf). leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents
   - Step 7: perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft); perWeekCents = perDayCents * Math.min(7, daysLeft); shortfallCents = Math.max(0, -leftCents)
   - Step 8: nextMonthStart = dayDate(dayNumber(last) + 1); assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart))
   - Return { asOf, limit } where limit has exactly the keys of SpendingLimit

Let me check what otherSpending does:
- From the imports: `otherSpending(data, ids, from, to)` is from forecast.ts

Now let me implement both functions.

For `limitAssumptions`:
1. Always add: "Counts only recurring income, not gifts, bonuses from others or tax refunds."
2. Always add: "Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet."
3. Always add: "Counts card purchases on the day they are made, so card payments aren't taken off."
4. Only if credit accounts' balanceCents sum < 0: `You owe $Y on credit cards now. Paying that down would leave less to spend.` where Y is minus the sum
5. Always add: "Savings are your regular transfers into savings accounts. Your savings goals aren't set aside."
6. Always add: "Bills that come less than once a month, such as yearly insurance, count only once they are paid."
7. Only if laterCents > 0: `Leaves $L in bills and loan payments due in the first 7 days of next month to next month's limit.`
8. Always add: "Doesn't look at your account balances."

For step 4, I need to sum balanceCents of accounts with type "credit". Let me check the DataSet type to understand the structure...

Looking at the test: `account("card", "credit", balance)` - so accounts have a balanceCents property.

Let me implement:

```ts
function limitAssumptions(data: DataSet, laterCents: number): string[] {
  const assumptions: string[] = [];
  
  // 1
  assumptions.push("Counts only recurring income, not gifts, bonuses from others or tax refunds.");
  // 2
  assumptions.push("Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet.");
  // 3
  assumptions.push("Counts card purchases on the day they are made, so card payments aren't taken off.");
  
  // 4 - credit card debt
  const creditBalance = data.accounts
    .filter(acc => acc.type === "credit")
    .reduce((sum, acc) => sum + acc.balanceCents, 0);
  if (creditBalance < 0) {
    assumptions.push(`You owe ${formatCents(-creditBalance)} on credit cards now. Paying that down would leave less to spend.`);
  }
  
  // 5
  assumptions.push("Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.");
  // 6
  assumptions.push("Bills that come less than once a month, such as yearly insurance, count only once they are paid.");
  
  // 7 - later bills
  if (laterCents > 0) {
    assumptions.push(`Leaves ${formatCents(laterCents)} in bills and loan payments due in the first 7 days of next month to next month's limit.`);
  }
  
  // 8
  assumptions.push("Doesn't look at your account balances.");
  
  return assumptions;
}
```

For `spendingLimit`:

```ts
export function spendingLimit(data: DataSet): SpendingLimitResult {
  // Step 1
  if (data.transactions.length === 0) {
    return { asOf: null, limit: null };
  }
  
  // asOf is the newest transaction date
  const asOf = data.transactions.reduce((max, tx) => tx.date > max ? tx.date : max, data.transactions[0].date);
  
  // Step 2
  const found = detectItems(data, asOf);
  const hasIncome = found.some(item => item.direction === "in");
  if (!hasIncome) {
    return { asOf, limit: null };
  }
  
  // Step 3
  const { first, last } = monthBounds(asOf);
  const month = asOf.slice(0, 7);
  const daysLeft = dayNumber(last) - dayNumber(asOf) + 1;
  
  // Step 4
  const saved = detectItems(savingsData(data), asOf);
  
  // Step 5
  const items = limitItems(data, found, saved, first, asOf, last);
  
  // Step 6
  const incomeCents = items.filter(i => i.kind === "income").reduce((s, i) => s + i.amountCents, 0);
  const billsCents = items.filter(i => i.kind === "bill").reduce((s, i) => s + i.amountCents, 0);
  const debtCents = items.filter(i => i.kind === "debt").reduce((s, i) => s + i.amountCents, 0);
  const savingsCents = items.filter(i => i.kind === "savings").reduce((s, i) => s + i.amountCents, 0);
  
  // spentCents = otherSpending(data, a Set of the ids of all items of found, first, asOf)
  const ids = new Set<string>();
  for (const item of found) {
    for (const id of item.ids) {
      ids.add(id);
    }
  }
  const spentCents = otherSpending(data, ids, first, asOf);
  
  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;
  
  // Step 7
  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);
  const perWeekCents = perDayCents * Math.min(7, daysLeft);
  const shortfallCents = Math.max(0, -leftCents);
  
  // Step 8
  const nextMonthStart = dayDate(dayNumber(last) + 1);
  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart));
  
  // Ensure no -0
  const ensureNonNegZero = (n: number) => n === 0 ? 0 : n;
  
  return {
    asOf,
    limit: {
      month,
      daysLeft,
      incomeCents: ensureNonNegZero(incomeCents),
      billsCents: ensureNonNegZero(billsCents),
      debtCents: ensureNonNegZero(debtCents),
      savingsCents: ensureNonNegZero(savingsCents),
      spentCents: ensureNonNegZero(spentCents),
      leftCents,
      perDayCents,
      perWeekCents,
      shortfallCents,
      items,
      assumptions,
    },
  };
}
```

Wait, I need to be careful about -0. The constraint says "No number is -0". In JavaScript, 0 and -0

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":1,"end_line":100}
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

Good, I can see the dayNumber function. Now let me check the otherSpending function signature:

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

Good. Now let me check the DataSet type to understand accounts structure:

### Tool grep

```
{"pattern":"export type DataSet","path":"packages/shared/src/reports.ts"}
```

→

```
packages/shared/src/reports.ts:14: export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
```

## Turn 5 (tool_calls)

### Thinking

Good. Now let me check the Account type:

### Tool grep

```
{"pattern":"export type Account","path":"packages/shared/src/schemas.ts"}
```

→

```
packages/shared/src/schemas.ts:46: export type Account = z.infer<typeof accountSchema>;
```

## Turn 6 (tool_calls)

### Thinking

Let me look at the accountSchema:

### Tool grep

```
{"pattern":"accountSchema","path":"packages/shared/src/schemas.ts"}
```

→

```
packages/shared/src/schemas.ts:38: export const accountSchema = z.strictObject({
packages/shared/src/schemas.ts:46: export type Account = z.infer<typeof accountSchema>;
packages/shared/src/schemas.ts:78: .array(accountSchema)
```

## Turn 7 (tool_calls)

### Thinking

Let me read the accountSchema definition:

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":38,"end_line":50}
```

→

```
   38  export const accountSchema = z.strictObject({
   39    id,
   40    name: z.string().min(1),
   41    institution: z.string().min(1),
   42    type: z.enum(["checking", "savings", "credit", "loan"]),
   43    balanceCents: cents,
   44    creditLimitCents: cents.min(0).nullable(),
   45  });
   46  export type Account = z.infer<typeof accountSchema>;
   47  
   48  export const liabilitySchema = z.strictObject({
   49    accountId: id,
   50    /** 22.99 means 22.99%. */
[lines 38-50 of 201]
```

## Turn 8 (tool_calls)

### Thinking

Good. So Account has `type` which can be "checking", "savings", "credit", or "loan", and `balanceCents`.

Now I have all the information I need. Let me implement both functions:

For `limitAssumptions`:
- Always add sentences 1, 2, 3
- Sentence 4: only if credit accounts' balanceCents sum < 0
- Always add sentences 5, 6
- Sentence 7: only if laterCents > 0
- Always add sentence 8

For `spendingLimit`:
- Step 1: Check if no transactions → return { asOf: null, limit: null }
- Step 2: detectItems, check if no "in" direction → return { asOf, limit: null }
- Step 3: monthBounds, month, daysLeft
- Step 4: detectItems on savingsData
- Step 5: limitItems
- Step 6: Sum by kind, spentCents, leftCents
- Step 7: perDayCents, perWeekCents, shortfallCents
- Step 8: nextMonthStart, assumptions
- Ensure no -0

Let me now write both functions:

### Tool write_function

```
{"marker":"limit-assumptions","code":"function limitAssumptions(data: DataSet, laterCents: number): string[] {\n  const assumptions: string[] = [];\n\n  // 1\n  assumptions.push(\"Counts only recurring income, not gifts, bonuses from others or tax refunds.\");\n  // 2\n  assumptions.push(\"Expects bills and income still to come this month at their usual amounts, so it may count pay you haven't received yet.\");\n  // 3\n  assumptions.push(\"Counts card purchases on the day they are made, so card payments aren't taken off.\");\n\n  // 4 - credit card debt\n  const creditBalance = data.accounts\n    .filter(acc => acc.type === \"credit\")\n    .reduce((sum, acc) => sum + acc.balanceCents, 0);\n  if (creditBalance < 0) {\n    assumptions.push(`You owe ${formatCents(-creditBalance)} on credit cards now. Paying that down would leave less to spend.`);\n  }\n\n  // 5\n  assumptions.push(\"Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.\");\n  // 6\n  assumptions.push(\"Bills that come less than once a month, such as yearly insurance, count only once they are paid.\");\n\n  // 7 - later bills\n  if (laterCents > 0) {\n    assumptions.push(`Leaves ${formatCents(laterCents)} in bills and loan payments due in the first 7 days of next month to next month's limit.`);\n  }\n\n  // 8\n  assumptions.push(\"Doesn't look at your account balances.\");\n\n  return assumptions;\n}"}
```

→

```
OK: wrote 47 lines between the limit-assumptions markers; still to write: spending-limit
```

## Turn 9 (tool_calls)

### Thinking

Good, now let me write the spendingLimit function:

### Tool write_function

```
{"marker":"spending-limit","code":"export function spendingLimit(data: DataSet): SpendingLimitResult {\n  // Step 1: No transactions\n  if (data.transactions.length === 0) {\n    return { asOf: null, limit: null };\n  }\n\n  // asOf is the newest transaction date\n  const asOf = data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0].date);\n\n  // Step 2: detectItems, check for \"in\" direction\n  const found = detectItems(data, asOf);\n  const hasIncome = found.some(item => item.direction === \"in\");\n  if (!hasIncome) {\n    return { asOf, limit: null };\n  }\n\n  // Step 3\n  const { first, last } = monthBounds(asOf);\n  const month = asOf.slice(0, 7);\n  const daysLeft = dayNumber(last) - dayNumber(asOf) + 1;\n\n  // Step 4\n  const saved = detectItems(savingsData(data), asOf);\n\n  // Step 5\n  const items = limitItems(data, found, saved, first, asOf, last);\n\n  // Step 6\n  const incomeCents = items.filter(i => i.kind === \"income\").reduce((s, i) => s + i.amountCents, 0);\n  const billsCents = items.filter(i => i.kind === \"bill\").reduce((s, i) => s + i.amountCents, 0);\n  const debtCents = items.filter(i => i.kind === \"debt\").reduce((s, i) => s + i.amountCents, 0);\n  const savingsCents = items.filter(i => i.kind === \"savings\").reduce((s, i) => s + i.amountCents, 0);\n\n  // spentCents = otherSpending(data, a Set of the ids of all items of found, first, asOf)\n  const ids = new Set<string>();\n  for (const item of found) {\n    for (const id of item.ids) {\n      ids.add(id);\n    }\n  }\n  const spentCents = otherSpending(data, ids, first, asOf);\n\n  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;\n\n  // Step 7\n  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);\n  const perWeekCents = perDayCents * Math.min(7, daysLeft);\n  const shortfallCents = Math.max(0, -leftCents);\n\n  // Step 8\n  const nextMonthStart = dayDate(dayNumber(last) + 1);\n  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextMonthStart));\n\n  // Ensure no -0\n  const noNegZero = (n: number) => n === 0 ? 0 : n;\n\n  return {\n    asOf,\n    limit: {\n      month,\n      daysLeft,\n      incomeCents: noNegZero(incomeCents),\n      billsCents: noNegZero(billsCents),\n      debtCents: noNegZero(debtCents),\n      savingsCents: noNegZero(savingsCents),\n      spentCents: noNegZero(spentCents),\n      leftCents,\n      perDayCents,\n      perWeekCents,\n      shortfallCents,\n      items,\n      assumptions,\n    },\n  };\n}"}
```

→

```
OK: wrote 96 lines between the spending-limit markers; all functions written
```

## Stopped: every marker written
