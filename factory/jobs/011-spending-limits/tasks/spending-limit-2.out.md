# implement spending-limit-2

target: packages/shared/src/spending-limit.ts
markers: later-bills, limit-assumptions, spending-limit

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing structure, imports, types, and constants available.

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
   55    const incomeItems = found.filter(item => item.direction === "in");
   56    if (incomeItems.length === 0) return null;
   57  
   58    return incomeItems.reduce((best, current) => {
   59      if (current.amountCents > best.amountCents) return current;
   60      if (current.amountCents < best.amountCents) return best;
   61      // Tie: earlier nextDate
   62      if (current.nextDate < best.nextDate) return current;
   63      if (current.nextDate > best.nextDate) return best;
   64      // Tie: smaller name (plain <)
   65      if (current.name < best.name) return current;
   66      return best;
   67    });
   68  }
   69  // FACTORY:END main-income
   70  
   71  // FACTORY:BEGIN savings-data
   72  /**
   73   * The data that savings are detected in: { accounts: data.accounts, transactions, labels: {} },
   74   * where `transactions` is a new array keeping, in order, only those of data.transactions that have
   75   * a positive amountCents, are on an account whose type is "savings", and whose label is "transfer"
   76   * (read data.labels[id] only if Object.hasOwn(data.labels, id), so an id such as "constructor" is
   77   * safe). Changes none of its inputs.
   78   */
   79  function savingsData(data: DataSet): DataSet {
   80    const filteredTransactions = data.transactions.filter(tx => {
   81      if (tx.amountCents <= 0) return false;
   82      const account = data.accounts.find(acc => acc.id === tx.accountId);
   83      if (!account || account.type !== "savings") return false;
   84      if (!Object.hasOwn(data.labe
```

## Turn 2 (tool_calls)

### Thinking

Now I have the full file. Let me also look at the test file to understand the expected behavior better.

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

## Turn 3 (tool_calls)

### Thinking

Now I understand the full context. Let me implement the three functions:

1. `laterBillsCents` - sums amountCents for dates of recurringDates that are on or after nextPayday, for items with direction "out"
2. `limitAssumptions` - returns assumption sentences based on the data and laterCents
3. `spendingLimit` - the main function that computes the spending limit

Let me implement them one by one.

For `laterBillsCents`:
- Filter found items to those with direction "out"
- For each such item, get recurringDates(item, asOf, the date 6 days after nextPayday)
- Sum amountCents for dates that are on or after nextPayday
- Return 0 if none, never -0

For `limitAssumptions`:
- Always add assumptions 1, 2, 3
- Check if credit accounts sum to less than 0, if so add assumption 4
- Always add assumption 5
- If laterCents > 0, add assumption 6
- Always add assumption 7

For `spendingLimit`:
1. Get asOf (newest transaction date), or null if no transactions
2. If no transactions, return { asOf: null, limit: null }
3. found = detectItems(data, asOf)
4. income = mainIncome(found), if null return { asOf, limit: null }
5. payer, periodStart, nextPayday, daysLeft
6. saved = detectItems(savingsData(data), asOf)
7. items = limitItems(data, found, saved, periodStart, asOf, nextPayday)
8. Calculate incomeCents, billsCents, debtCents, savingsCents by summing items by kind
9. spentCents = otherSpending(data, Set of ids of all items of found, periodStart, asOf)
10. leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents
11. perDayCents, perWeekCents, shortfallCents
12. assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday))
13. Return { asOf, limit }

Let me write these functions now.

### Tool write_function

```
{"marker":"later-bills","code":"// FACTORY:BEGIN later-bills\n/**\n * The bills and loan payments due in the 7 days from the next payday: the sum of amountCents over\n * every date of recurringDates(item, asOf, the date 6 days after nextPayday) that is on or after\n * nextPayday, for each item of `found` with direction \"out\". 0 if there are none. Never -0.\n */\nfunction laterBillsCents(found: DetectedItem[], asOf: string, nextPayday: string): number {\n  const sixDaysAfter = dayDate(dayNumber(nextPayday) + 6);\n  let total = 0;\n  for (const item of found) {\n    if (item.direction !== \"out\") continue;\n    const dates = recurringDates(item, asOf, sixDaysAfter);\n    for (const date of dates) {\n      if (date >= nextPayday) {\n        total += item.amountCents;\n      }\n    }\n  }\n  return total || 0;\n}\n// FACTORY:END later-bills"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"limit-assumptions","code":"// FACTORY:BEGIN limit-assumptions\n/**\n * The assumptions as sentences, in this order, amounts from formatCents:\n * 1. \"Counts only recurring income, not gifts, bonuses from others or tax refunds.\"\n * 2. \"Expects bills and income still to come at their usual amounts.\"\n * 3. \"Counts card purchases on the day they are made, so card payments aren't taken off.\"\n * 4. Only if the balanceCents of the \"credit\" accounts sum to less than 0:\n *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus\n *    that sum; loan accounts don't count)\n * 5. \"Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.\"\n * 6. Only if laterCents > 0: `Doesn't set money aside for $L in bills and loan payments due in the\n *    7 days from your next payday.` (L is laterCents)\n * 7. \"Doesn't look at your account balances.\"\n * formatCents already includes the \"$\".\n */\nfunction limitAssumptions(data: DataSet, laterCents: number): string[] {\n  const assumptions: string[] = [\n    \"Counts only recurring income, not gifts, bonuses from others or tax refunds.\",\n    \"Expects bills and income still to come at their usual amounts.\",\n    \"Counts card purchases on the day they are made, so card payments aren't taken off.\",\n  ];\n\n  const creditSum = data.accounts\n    .filter(acc => acc.type === \"credit\")\n    .reduce((sum, acc) => sum + acc.balanceCents, 0);\n  if (creditSum < 0) {\n    assumptions.push(`You owe ${formatCents(-creditSum)} on credit cards now. Paying that down would leave less to spend.`);\n  }\n\n  assumptions.push(\"Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.\");\n\n  if (laterCents > 0) {\n    assumptions.push(`Doesn't set money aside for ${formatCents(laterCents)} in bills and loan payments due in the 7 days from your next payday.`);\n  }\n\n  assumptions.push(\"Doesn't look at your account balances.\");\n\n  return assumptions;\n}\n// FACTORY:END limit-assumptions"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"spending-limit","code":"// FACTORY:BEGIN spending-limit\n/**\n * The spending limit. data.labels holds effective labels. Changes none of its inputs.\n * 1. asOf is the newest transaction date (never the clock). No transactions:\n *    { asOf: null, limit: null }.\n * 2. found = detectItems(data, asOf); income = mainIncome(found). If null: { asOf, limit: null }.\n * 3. payer = income.name, periodStart = income.lastDate, nextPayday = income.nextDate,\n *    daysLeft = dayNumber(nextPayday) - dayNumber(asOf). The period is periodStart to the day\n *    before nextPayday, both included.\n * 4. saved = detectItems(savingsData(data), asOf).\n * 5. items = limitItems(data, found, saved, periodStart, asOf, nextPayday).\n * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by\n *    kind (\"income\", \"bill\", \"debt\", \"savings\"). spentCents = otherSpending(data, a Set of the ids\n *    of all items of found, periodStart, asOf).\n *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.\n * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);\n *    perWeekCents = perDayCents * Math.min(7, daysLeft);\n *    shortfallCents = Math.max(0, -leftCents).\n * 8. assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday)).\n * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the\n * keys of SpendingLimit.\n */\nexport function spendingLimit(data: DataSet): SpendingLimitResult {\n  // Step 1: asOf is the newest transaction date\n  if (data.transactions.length === 0) {\n    return { asOf: null, limit: null };\n  }\n  const asOf = data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0]!.date);\n\n  // Step 2: detect items and find main income\n  const found = detectItems(data, asOf);\n  const income = mainIncome(found);\n  if (income === null) {\n    return { asOf, limit: null };\n  }\n\n  // Step 3: payer, periodStart, nextPayday, daysLeft\n  const payer = income.name;\n  const periodStart = income.lastDate;\n  const nextPayday = income.nextDate;\n  const daysLeft = dayNumber(nextPayday) - dayNumber(asOf);\n\n  // Step 4: savings data\n  const saved = detectItems(savingsData(data), asOf);\n\n  // Step 5: limit items\n  const items = limitItems(data, found, saved, periodStart, asOf, nextPayday);\n\n  // Step 6: sums by kind\n  const incomeCents = items.filter(i => i.kind === \"income\").reduce((s, i) => s + i.amountCents, 0);\n  const billsCents = items.filter(i => i.kind === \"bill\").reduce((s, i) => s + i.amountCents, 0);\n  const debtCents = items.filter(i => i.kind === \"debt\").reduce((s, i) => s + i.amountCents, 0);\n  const savingsCents = items.filter(i => i.kind === \"savings\").reduce((s, i) => s + i.amountCents, 0);\n\n  const recurringIds = new Set(found.flatMap(item => item.ids));\n  const spentCents = otherSpending(data, recurringIds, periodStart, asOf);\n\n  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;\n\n  // Step 7: perDayCents, perWeekCents, shortfallCents\n  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);\n  const perWeekCents = perDayCents * Math.min(7, daysLeft);\n  const shortfallCents = Math.max(0, -leftCents);\n\n  // Step 8: assumptions\n  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday));\n\n  return {\n    asOf,\n    limit: {\n      payer,\n      periodStart,\n      nextPayday,\n      daysLeft,\n      incomeCents,\n      billsCents,\n      debtCents,\n      savingsCents,\n      spentCents,\n      leftCents,\n      perDayCents,\n      perWeekCents,\n      shortfallCents,\n      items,\n      assumptions,\n    },\n  };\n}\n// FACTORY:END spending-limit"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite them without those lines.

### Tool write_function

```
{"marker":"later-bills","code":"/**\n * The bills and loan payments due in the 7 days from the next payday: the sum of amountCents over\n * every date of recurringDates(item, asOf, the date 6 days after nextPayday) that is on or after\n * nextPayday, for each item of `found` with direction \"out\". 0 if there are none. Never -0.\n */\nfunction laterBillsCents(found: DetectedItem[], asOf: string, nextPayday: string): number {\n  const sixDaysAfter = dayDate(dayNumber(nextPayday) + 6);\n  let total = 0;\n  for (const item of found) {\n    if (item.direction !== \"out\") continue;\n    const dates = recurringDates(item, asOf, sixDaysAfter);\n    for (const date of dates) {\n      if (date >= nextPayday) {\n        total += item.amountCents;\n      }\n    }\n  }\n  return total || 0;\n}"}
```

→

```
OK: wrote 19 lines between the later-bills markers; still to write: limit-assumptions, spending-limit
```

### Tool write_function

```
{"marker":"limit-assumptions","code":"/**\n * The assumptions as sentences, in this order, amounts from formatCents:\n * 1. \"Counts only recurring income, not gifts, bonuses from others or tax refunds.\"\n * 2. \"Expects bills and income still to come at their usual amounts.\"\n * 3. \"Counts card purchases on the day they are made, so card payments aren't taken off.\"\n * 4. Only if the balanceCents of the \"credit\" accounts sum to less than 0:\n *    `You owe $Y on credit cards now. Paying that down would leave less to spend.` (Y is minus\n *    that sum; loan accounts don't count)\n * 5. \"Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.\"\n * 6. Only if laterCents > 0: `Doesn't set money aside for $L in bills and loan payments due in the\n *    7 days from your next payday.` (L is laterCents)\n * 7. \"Doesn't look at your account balances.\"\n * formatCents already includes the \"$\".\n */\nfunction limitAssumptions(data: DataSet, laterCents: number): string[] {\n  const assumptions: string[] = [\n    \"Counts only recurring income, not gifts, bonuses from others or tax refunds.\",\n    \"Expects bills and income still to come at their usual amounts.\",\n    \"Counts card purchases on the day they are made, so card payments aren't taken off.\",\n  ];\n\n  const creditSum = data.accounts\n    .filter(acc => acc.type === \"credit\")\n    .reduce((sum, acc) => sum + acc.balanceCents, 0);\n  if (creditSum < 0) {\n    assumptions.push(`You owe ${formatCents(-creditSum)} on credit cards now. Paying that down would leave less to spend.`);\n  }\n\n  assumptions.push(\"Savings are your regular transfers into savings accounts. Your savings goals aren't set aside.\");\n\n  if (laterCents > 0) {\n    assumptions.push(`Doesn't set money aside for ${formatCents(laterCents)} in bills and loan payments due in the 7 days from your next payday.`);\n  }\n\n  assumptions.push(\"Doesn't look at your account balances.\");\n\n  return assumptions;\n}"}
```

→

```
OK: wrote 38 lines between the limit-assumptions markers; still to write: spending-limit
```

### Tool write_function

```
{"marker":"spending-limit","code":"/**\n * The spending limit. data.labels holds effective labels. Changes none of its inputs.\n * 1. asOf is the newest transaction date (never the clock). No transactions:\n *    { asOf: null, limit: null }.\n * 2. found = detectItems(data, asOf); income = mainIncome(found). If null: { asOf, limit: null }.\n * 3. payer = income.name, periodStart = income.lastDate, nextPayday = income.nextDate,\n *    daysLeft = dayNumber(nextPayday) - dayNumber(asOf). The period is periodStart to the day\n *    before nextPayday, both included.\n * 4. saved = detectItems(savingsData(data), asOf).\n * 5. items = limitItems(data, found, saved, periodStart, asOf, nextPayday).\n * 6. incomeCents, billsCents, debtCents and savingsCents are the sums of items' amountCents by\n *    kind (\"income\", \"bill\", \"debt\", \"savings\"). spentCents = otherSpending(data, a Set of the ids\n *    of all items of found, periodStart, asOf).\n *    leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents.\n * 7. perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);\n *    perWeekCents = perDayCents * Math.min(7, daysLeft);\n *    shortfallCents = Math.max(0, -leftCents).\n * 8. assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday)).\n * No number is -0. The formula (steps 6 and 7) stays in this function. The limit has exactly the\n * keys of SpendingLimit.\n */\nexport function spendingLimit(data: DataSet): SpendingLimitResult {\n  // Step 1: asOf is the newest transaction date\n  if (data.transactions.length === 0) {\n    return { asOf: null, limit: null };\n  }\n  const asOf = data.transactions.reduce((max, tx) => (tx.date > max ? tx.date : max), data.transactions[0]!.date);\n\n  // Step 2: detect items and find main income\n  const found = detectItems(data, asOf);\n  const income = mainIncome(found);\n  if (income === null) {\n    return { asOf, limit: null };\n  }\n\n  // Step 3: payer, periodStart, nextPayday, daysLeft\n  const payer = income.name;\n  const periodStart = income.lastDate;\n  const nextPayday = income.nextDate;\n  const daysLeft = dayNumber(nextPayday) - dayNumber(asOf);\n\n  // Step 4: savings data\n  const saved = detectItems(savingsData(data), asOf);\n\n  // Step 5: limit items\n  const items = limitItems(data, found, saved, periodStart, asOf, nextPayday);\n\n  // Step 6: sums by kind\n  const incomeCents = items.filter(i => i.kind === \"income\").reduce((s, i) => s + i.amountCents, 0);\n  const billsCents = items.filter(i => i.kind === \"bill\").reduce((s, i) => s + i.amountCents, 0);\n  const debtCents = items.filter(i => i.kind === \"debt\").reduce((s, i) => s + i.amountCents, 0);\n  const savingsCents = items.filter(i => i.kind === \"savings\").reduce((s, i) => s + i.amountCents, 0);\n\n  const recurringIds = new Set(found.flatMap(item => item.ids));\n  const spentCents = otherSpending(data, recurringIds, periodStart, asOf);\n\n  const leftCents = incomeCents - billsCents - debtCents - savingsCents - spentCents;\n\n  // Step 7: perDayCents, perWeekCents, shortfallCents\n  const perDayCents = Math.floor(Math.max(0, leftCents) / daysLeft);\n  const perWeekCents = perDayCents * Math.min(7, daysLeft);\n  const shortfallCents = Math.max(0, -leftCents);\n\n  // Step 8: assumptions\n  const assumptions = limitAssumptions(data, laterBillsCents(found, asOf, nextPayday));\n\n  return {\n    asOf,\n    limit: {\n      payer,\n      periodStart,\n      nextPayday,\n      daysLeft,\n      incomeCents,\n      billsCents,\n      debtCents,\n      savingsCents,\n      spentCents,\n      leftCents,\n      perDayCents,\n      perWeekCents,\n      shortfallCents,\n      items,\n      assumptions,\n    },\n  };\n}"}
```

→

```
OK: wrote 87 lines between the spending-limit markers; all functions written
```

## Stopped: every marker written
