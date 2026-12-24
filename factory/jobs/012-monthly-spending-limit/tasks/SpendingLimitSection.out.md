# implement SpendingLimitSection

target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary, limit-items-table

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, and helpers available.

### Tool read_file

```
{"path":"packages/web/src/SpendingLimitSection.tsx"}
```

→

```
    1  // How much can still be spent this calendar month, and every number behind it.
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { LimitItem, SpendingLimit, SpendingLimitResult } from "@finapp/shared/spending-limit";
    4  import type { ReactElement } from "react";
    5  import { formatDay, formatMonth } from "./format.ts";
    6  
    7  const KINDS: Record<LimitItem["kind"], string> = {
    8    income: "Income",
    9    bill: "Bill",
   10    debt: "Debt payment",
   11    savings: "Savings",
   12  };
   13  
   14  /** 1 gives "1 day", any other number n gives "n days". */
   15  const days = (n: number): string => (n === 1 ? "1 day" : `${n} days`);
   16  
   17  // FACTORY:BEGIN limit-summary
   18  /**
   19   * The headline, as a fragment, in this order:
   20   * - only if shortfallCents is 0: <p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>
   21   * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
   22   *   when daysLeft < 7 the sentence is instead
   23   *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:
   24   *   perWeekCents); daysLeft of exactly 7 says "a week";
   25   * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>
   26   * - <p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>
   27   * Each sentence is one string. Throws nothing.
   28   */
   29  function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
   30    throw new Error("not implemented");
   31  }
   32  // FACTORY:END limit-summary
   33  
   34  /**
   35   * A fragment of:
   36   * - <h3>The numbers behind it</h3>
   37   * - <div className="table-scroll" tabIndex={0}> with <table aria-label="The numbers behind it">:
   38   *   a <thead> row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; a
   39   *   <tbody> with six rows, each <th scope="row">label</th><td className="amount">value</td>:
   40   *   "Expected income" formatCents(incomeCents); "Bills" formatCents(-billsCents);
   41   *   "Debt payments" formatCents(-debtCents); "Savings" formatCents(-savingsCents);
   42   *   "Already spent" formatCents(-spentCents); "Left to spend" formatCents(leftCents).
   43   *   (formatCents shows -0 as "$0.00".)
   44   * - below it <p>{`Left to spend is divided by ${days(daysLeft)}.`}</p> (one string)
   45   */
   46  function LimitNumbers({ limit }: { limit: SpendingLimit }): ReactElement {
   47    const { incomeCents, billsCents, debtCents, savingsCents, spentCents, leftCents, daysLeft } = limit;
   48  
   49    return (
   50      <>
   51        <h3>The numbers behind it</h3>
   52        <div className="table-scroll" tabIndex={0}>
   53          <table aria-label="The numbers behind it">
   54            <thead>
   55              <tr>
   56                <th scope="col">Item</th>
   57                <th scope="col" className="amount">Amount</th>
   58              </tr>
   59            </thead>
   60            <tbody>
   61              <tr>
   62                <th scope="row">Expected income</th>
   63                <td className="amount">{formatCents(incomeCents)}</td>
   64              </tr>
   65              <tr>
   66                <th scope="row">Bills</th>
   67                <td className="amount">{formatCents(-billsCents)}</td>
   68              </tr>
   69              <tr>
   70                <th scope="row">Debt payments</th>
   71                <td className="amount">{formatCents(-debtCents)}</td>
   72              </tr>
   73              <tr>
   74                <th scope="row">Savings</th>
   75                <td className="amount">{formatCents(-savingsCents)}</td>
   76              </tr>
  
```

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { CATEGORIES } from "@finapp/shared/categories";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { Account, Category } from "@finapp/shared/schemas";
    5  
    6  /**
    7   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    8   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    9   */
   10  export function formatDay(date: string): string {
   11    const [year, month, day] = date.split("-");
   12    const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
   13    return d.toLocaleDateString("en-US", {
   14      timeZone: "UTC",
   15      month: "short",
   16      day: "numeric",
   17      year: "numeric",
   18    });
   19  }
   20  
   21  /**
   22   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   23   */
   24  export function formatMonth(month: string): string {
   25    const [year, mo] = month.split("-");
   26    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   27    return d.toLocaleDateString("en-US", {
   28      timeZone: "UTC",
   29      month: "long",
   30      year: "numeric",
   31    });
   32  }
   33  
   34  /**
   35   * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
   36   * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
   37   * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
   38   */
   39  export function categoryLabel(category: Category | null): string {
   40    if (category === null) return "Unlabeled";
   41    if ((CATEGORIES as readonly string[]).includes(category)) {
   42      return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
   43    }
   44    return category;
   45  }
   46  
   47  /**
   48   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   49   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   50   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   51   */
   52  export function formatBalance(account: Account): string {
   53    if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
   54      return formatCents(-account.balanceCents) + " owed";
   55    }
   56    return formatCents(account.balanceCents);
   57  }
   58  
   59  /**
   60   * An ISO date-time as local date and time, without seconds, in the dashboard's style:
   61   * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
   62   * timeStyle: "short" }). `iso` is a valid date-time.
   63   */
   64  export function formatDateTime(iso: string): string {
   65    return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
   66  }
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

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/web/src/spending-limit.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC9: the spending limit section.
    3  import type { SpendingLimit } from "@finapp/shared/spending-limit";
    4  import { cleanup, render, screen, within } from "@testing-library/react";
    5  import { readFileSync } from "node:fs";
    6  import { join } from "node:path";
    7  import { afterEach, describe, expect, it } from "vitest";
    8  import { TOOL_PHRASES } from "./ChatSection.tsx";
    9  import { SpendingLimitSection } from "./SpendingLimitSection.tsx";
   10  
   11  afterEach(cleanup);
   12  
   13  const HOSTILE = "<img src=x>";
   14  const limit: SpendingLimit = {
   15    month: "2026-12", daysLeft: 10,
   16    incomeCents: 235000, billsCents: 100000, debtCents: 32500, savingsCents: 0, spentCents: 22500,
   17    leftCents: 80000, perDayCents: 8000, perWeekCents: 56000, shortfallCents: 0,
   18    items: [
   19      { date: "2026-12-18", name: "Quillstone Design", kind: "income", amountCents: 235000, expected: false },
   20      { date: "2026-12-23", name: HOSTILE, kind: "bill", amountCents: 100000, expected: true },
   21      { date: "2026-12-24", name: "Lender", kind: "debt", amountCents: 32500, expected: true },
   22      { date: "2026-12-26", name: "Fund", kind: "savings", amountCents: 100, expected: false },
   23    ],
   24    assumptions: ["First thing.", "Second thing."],
   25  };
   26  const show = (fields: Partial<SpendingLimit> = {}) =>
   27    render(<SpendingLimitSection result={{ asOf: "2026-12-22", limit: { ...limit, ...fields } }} />);
   28  const cells = (name: string) =>
   29    within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
   30  
   31  describe("SpendingLimitSection", () => {
   32    const note = (n: string) => `As of Dec 22, 2026, with ${n} left in the month, counting that day.`;
   33  
   34    it("gives what is left for the month, then the daily and weekly limit", () => {
   35      show();
   36      expect(TOOL_PHRASES.get_spending_limit).toBe("Looked at your spending limit");
   37      expect(screen.getByRole("heading", { level: 2, name: "Spending limit" })).toBeTruthy();
   38      const left = screen.getByText("You have $800.00 left to spend in December 2026.");
   39      expect(left.className).toBe("total");
   40      expect(left.previousElementSibling!.tagName).toBe("H2");
   41      expect(left.nextElementSibling!.textContent).toBe("You can spend $80.00 a day, or $560.00 a week.");
   42      expect(screen.getByText(note("10 days")).className).toBe("note");
   43      expect(screen.queryByText(/You are short|payday|pay period/)).toBeNull();
   44    });
   45  
   46    it("says until the end of the month when fewer than 7 days are left", () => {
   47      show({ daysLeft: 3, perWeekCents: 24000 });
   48      expect(screen.getByText("You can spend $80.00 a day, or $240.00 until the end of the month.")).toBeTruthy();
   49      expect(screen.getByText(note("3 days"))).toBeTruthy();
   50      expect(screen.queryByText(/a week\./)).toBeNull();
   51    });
   52  
   53    it("says a week when exactly 7 days are left", () => {
   54      show({ daysLeft: 7 });
   55      expect(screen.getByText("You can spend $80.00 a day, or $560.00 a week.")).toBeTruthy();
   56      expect(screen.getByText(note("7 days"))).toBeTruthy();
   57    });
   58  
   59    it("uses the singular for one day", () => {
   60      show({ daysLeft: 1, perWeekCents: 8000 });
   61      expect(screen.getByText("You can spend $80.00 a day, or $80.00 until the end of the month.")).toBeTruthy();
   62      expect(screen.getByText(note("1 day"))).toBeTruthy();
   63      expect(screen.getByText("Left to spend is divided by 1 day.")).toBeTruthy();
   64    });
   65  
   66    it("shows the shortfall and a negative amount left", () => {
   67      show({ leftCents: -12000, perDayCents: 0, perWeekCents: 0, shortfallCents: 12000 });
   68      expect(screen.getByText("You are
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Let me implement both functions:

1. `LimitSummary` - The headline with conditional paragraphs
2. `LimitItems` - A table showing items

For `LimitSummary`:
- If shortfallCents is 0, show: `<p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>`
- Always show: `<p className="total">...</p>` with either "a week" or "until the end of the month" depending on daysLeft
- If shortfallCents > 0, show: `<p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>`
- Always show: `<p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>`

For `LimitItems`:
- `<h3>What is counted this month</h3>`
- `<div className="table-scroll" tabIndex={0}>` with `<table aria-label="What is counted this month">`
- `<thead>` with `<th scope="col">` for Date, Name, Type, Status, Amount (Amount has className="amount")
- `<tbody>` with one `<tr>` per item, in order (key: its index)
- Each row: `<th scope="row" className="date">formatDay(date)</th>`, `<td className="name-cell">{name}</td>`, `<td>KINDS[kind]</td>`, `<td>"Expected" if expected else "Done"</td>`, `<td className="amount">: formatCents(amountCents) for "income", formatCents(-amountCents) for every other kind`
- Empty list gives empty tbody

Let me write both functions.

### Tool write_function

```
{"marker":"limit-summary","code":"// FACTORY:BEGIN limit-summary\n/**\n * The headline, as a fragment, in this order:\n * - only if shortfallCents is 0: <p className=\"total\">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>\n * - <p className=\"total\">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;\n *   when daysLeft < 7 the sentence is instead\n *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:\n *   perWeekCents); daysLeft of exactly 7 says \"a week\";\n * - only if shortfallCents > 0: <p className=\"total\">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>\n * - <p className=\"note\">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>\n * Each sentence is one string. Throws nothing.\n */\nfunction LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {\n  const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;\n\n  const paragraphs: ReactElement[] = [];\n\n  if (shortfallCents === 0) {\n    paragraphs.push(\n      <p className=\"total\">\n        {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}\n      </p>\n    );\n  }\n\n  const weekText = daysLeft < 7 ? \"until the end of the month\" : \"a week\";\n  paragraphs.push(\n    <p className=\"total\">\n      {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}\n    </p>\n  );\n\n  if (shortfallCents > 0) {\n    paragraphs.push(\n      <p className=\"total\">\n        {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}\n      </p>\n    );\n  }\n\n  paragraphs.push(\n    <p className=\"note\">\n      {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}\n    </p>\n  );\n\n  return <>{paragraphs}</>;\n}\n// FACTORY:END limit-summary"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"limit-items-table","code":"// FACTORY:BEGIN limit-items-table\n/**\n * A fragment of:\n * - <h3>What is counted this month</h3>\n * - <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"What is counted this month\">:\n *   a <thead> row of <th scope=\"col\">: Date, Name, Type, Status, Amount (Amount has\n *   className=\"amount\"); a <tbody> with one <tr> per item, in order (key: its index):\n *   <th scope=\"row\" className=\"date\">formatDay(date)</th>, <td className=\"name-cell\">{name}</td>,\n *   <td>KINDS[kind]</td>, <td>\"Expected\" if expected else \"Done\"</td>,\n *   <td className=\"amount\">: formatCents(amountCents) for \"income\", formatCents(-amountCents) for\n *   every other kind</td>.\n * Names are bank text: only ever React text. No inline styles. An empty list gives an empty tbody.\n */\nfunction LimitItems({ items }: { items: LimitItem[] }): ReactElement {\n  return (\n    <>\n      <h3>What is counted this month</h3>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"What is counted this month\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Date</th>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Type</th>\n              <th scope=\"col\">Status</th>\n              <th scope=\"col\" className=\"amount\">Amount</th>\n            </tr>\n          </thead>\n          <tbody>\n            {items.map((item, index) => (\n              <tr key={index}>\n                <th scope=\"row\" className=\"date\">\n                  {formatDay(item.date)}\n                </th>\n                <td className=\"name-cell\">{item.name}</td>\n                <td>{KINDS[item.kind]}</td>\n                <td>{item.expected ? \"Expected\" : \"Done\"}</td>\n                <td className=\"amount\">\n                  {item.kind === \"income\"\n                    ? formatCents(item.amountCents)\n                    : formatCents(-item.amountCents)}\n                </td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </>\n  );\n}\n// FACTORY:END limit-items-table"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite both functions without those lines.

### Tool write_function

```
{"code":"/**\n * The headline, as a fragment, in this order:\n * - only if shortfallCents is 0: <p className=\"total\">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>\n * - <p className=\"total\">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;\n *   when daysLeft < 7 the sentence is instead\n *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:\n *   perWeekCents); daysLeft of exactly 7 says \"a week\";\n * - only if shortfallCents > 0: <p className=\"total\">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>\n * - <p className=\"note\">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>\n * Each sentence is one string. Throws nothing.\n */\nfunction LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {\n  const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;\n\n  const paragraphs: ReactElement[] = [];\n\n  if (shortfallCents === 0) {\n    paragraphs.push(\n      <p className=\"total\">\n        {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}\n      </p>\n    );\n  }\n\n  const weekText = daysLeft < 7 ? \"until the end of the month\" : \"a week\";\n  paragraphs.push(\n    <p className=\"total\">\n      {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}\n    </p>\n  );\n\n  if (shortfallCents > 0) {\n    paragraphs.push(\n      <p className=\"total\">\n        {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}\n      </p>\n    );\n  }\n\n  paragraphs.push(\n    <p className=\"note\">\n      {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}\n    </p>\n  );\n\n  return <>{paragraphs}</>;\n}","marker":"limit-summary"}
```

→

```
OK: wrote 47 lines between the limit-summary markers; still to write: limit-items-table
```

### Tool write_function

```
{"code":"/**\n * A fragment of:\n * - <h3>What is counted this month</h3>\n * - <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"What is counted this month\">:\n *   a <thead> row of <th scope=\"col\">: Date, Name, Type, Status, Amount (Amount has\n *   className=\"amount\"); a <tbody> with one <tr> per item, in order (key: its index):\n *   <th scope=\"row\" className=\"date\">formatDay(date)</th>, <td className=\"name-cell\">{name}</td>,\n *   <td>KINDS[kind]</td>, <td>\"Expected\" if expected else \"Done\"</td>,\n *   <td className=\"amount\">: formatCents(amountCents) for \"income\", formatCents(-amountCents) for\n *   every other kind</td>.\n * Names are bank text: only ever React text. No inline styles. An empty list gives an empty tbody.\n */\nfunction LimitItems({ items }: { items: LimitItem[] }): ReactElement {\n  return (\n    <>\n      <h3>What is counted this month</h3>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"What is counted this month\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Date</th>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Type</th>\n              <th scope=\"col\">Status</th>\n              <th scope=\"col\" className=\"amount\">Amount</th>\n            </tr>\n          </thead>\n          <tbody>\n            {items.map((item, index) => (\n              <tr key={index}>\n                <th scope=\"row\" className=\"date\">\n                  {formatDay(item.date)}\n                </th>\n                <td className=\"name-cell\">{item.name}</td>\n                <td>{KINDS[item.kind]}</td>\n                <td>{item.expected ? \"Expected\" : \"Done\"}</td>\n                <td className=\"amount\">\n                  {item.kind === \"income\"\n                    ? formatCents(item.amountCents)\n                    : formatCents(-item.amountCents)}\n                </td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </>\n  );\n}","marker":"limit-items-table"}
```

→

```
OK: wrote 49 lines between the limit-items-table markers; all functions written
```

## Stopped: every marker written
