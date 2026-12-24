# implement web

target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary, limit-numbers, limit-counted, limit-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the related files to understand the context, types, and helpers available.

### Tool read_file

```
{"path":"packages/web/src/SpendingLimitSection.tsx"}
```

→

```
    1  // How much can still be spent until the next payday, and every number behind it.
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { LimitItem, SpendingLimit, SpendingLimitResult } from "@finapp/shared/spending-limit";
    4  import type { ReactElement } from "react";
    5  import { formatDay } from "./format.ts";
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
   20   * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
   21   *   when daysLeft < 7 the sentence is instead
   22   *   `You can spend $80.00 a day, or $240.00 until your next payday.` (second amount: perWeekCents);
   23   *   daysLeft of exactly 7 says "a week";
   24   * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>;
   25   * - <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
   26   * Each sentence is one string. payer is bank text: only ever React text.
   27   */
   28  function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
   29    throw new Error("not implemented");
   30  }
   31  // FACTORY:END limit-summary
   32  
   33  // FACTORY:BEGIN limit-numbers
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
   47    throw new Error("not implemented");
   48  }
   49  // FACTORY:END limit-numbers
   50  
   51  // FACTORY:BEGIN limit-counted
   52  /**
   53   * A fragment of:
   54   * - <h3>What is counted this pay period</h3>
   55   * - <div className="table-scroll" tabIndex={0}> with <table aria-label="What is counted this pay period">:
   56   *   a <thead> row of <th scope="col">: Date, Name, Type, Status, Amount (Amount has
   57   *   className="amount"); a <tbody> with one <tr> per item, in order (key: its index):
   58   *   <th scope="row" className="date">formatDay(date)</th>, <td className="name-cell">{name}</td>,
   59   *   <td>KINDS[kind]</td>, <td>"Expected" if expected else "Done"</td>,
   60   *   <td className="amount">: formatCents(amountCents) for "income", formatCents(-amountCents) for
   61   *   every other kind</td>.
   62   * Names are bank text: only ever React text. No inline styles.
   63   */
   64  function LimitItems({ items }: { items: LimitItem[] }): ReactElement {
   65    throw new Error("not implemented");
   66  }
   67  // FACTORY:END limit-counted
   68  
   69  // FACTORY:BEGIN limit-section
   70  /**
   71   * <section aria-labelledby="spending-limit-heading"> with
   72   * <h2 id="spending-limit-heading">Spending limit</h2> and then:
   73   * - if result.limit and result.asOf are not n
```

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

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand exactly what the tests expect:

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
    5  import { afterEach, describe, expect, it } from "vitest";
    6  import { TOOL_PHRASES } from "./ChatSection.tsx";
    7  import { SpendingLimitSection } from "./SpendingLimitSection.tsx";
    8  
    9  afterEach(cleanup);
   10  
   11  const HOSTILE = "<img src=x>";
   12  const limit: SpendingLimit = {
   13    payer: "Quillstone Design", periodStart: "2026-12-18", nextPayday: "2027-01-01", daysLeft: 10,
   14    incomeCents: 235000, billsCents: 100000, debtCents: 32500, savingsCents: 0, spentCents: 22500,
   15    leftCents: 80000, perDayCents: 8000, perWeekCents: 56000, shortfallCents: 0,
   16    items: [
   17      { date: "2026-12-18", name: "Quillstone Design", kind: "income", amountCents: 235000, expected: false },
   18      { date: "2026-12-23", name: HOSTILE, kind: "bill", amountCents: 100000, expected: true },
   19      { date: "2026-12-24", name: "Lender", kind: "debt", amountCents: 32500, expected: true },
   20      { date: "2026-12-26", name: "Fund", kind: "savings", amountCents: 100, expected: false },
   21    ],
   22    assumptions: ["First thing.", "Second thing."],
   23  };
   24  const show = (fields: Partial<SpendingLimit> = {}) =>
   25    render(<SpendingLimitSection result={{ asOf: "2026-12-22", limit: { ...limit, ...fields } }} />);
   26  const cells = (name: string) =>
   27    within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
   28  
   29  describe("SpendingLimitSection", () => {
   30    it("gives the daily and weekly limit and where it stands", () => {
   31      show();
   32      expect(TOOL_PHRASES.get_spending_limit).toBe("Looked at your spending limit");
   33      expect(screen.getByRole("heading", { level: 2, name: "Spending limit" })).toBeTruthy();
   34      expect(screen.getByText("You can spend $80.00 a day, or $560.00 a week.")).toBeTruthy();
   35      expect(screen.getByText("As of Dec 22, 2026. Next payday: Jan 1, 2027, in 10 days, from Quillstone Design.").className).toBe("note");
   36      expect(screen.queryByText(/You are short/)).toBeNull();
   37    });
   38  
   39    it("says until your next payday when fewer than 7 days are left", () => {
   40      show({ daysLeft: 3, perWeekCents: 24000 });
   41      expect(screen.getByText("You can spend $80.00 a day, or $240.00 until your next payday.")).toBeTruthy();
   42      expect(screen.queryByText(/a week\./)).toBeNull();
   43    });
   44  
   45    it("says a week when exactly 7 days are left", () => {
   46      show({ daysLeft: 7 });
   47      expect(screen.getByText("You can spend $80.00 a day, or $560.00 a week.")).toBeTruthy();
   48    });
   49  
   50    it("uses the singular for one day", () => {
   51      show({ daysLeft: 1, perWeekCents: 8000 });
   52      expect(screen.getByText("You can spend $80.00 a day, or $80.00 until your next payday.")).toBeTruthy();
   53      expect(screen.getByText("As of Dec 22, 2026. Next payday: Jan 1, 2027, in 1 day, from Quillstone Design.")).toBeTruthy();
   54      expect(screen.getByText("Left to spend is divided by 1 day.")).toBeTruthy();
   55    });
   56  
   57    it("shows the shortfall and a negative amount left", () => {
   58      show({ leftCents: -12000, perDayCents: 0, perWeekCents: 0, shortfallCents: 12000 });
   59      expect(screen.getByText("You are short by $120.00 for this pay period.")).toBeTruthy();
   60      expect(screen.getByText("You can spend $0.00 a day, or $0.00 a week.")).toBeTruthy();
   61      expect(cells("The numbers behind it").at(-1)).toEqual(["Left to spend", "-$120.00"]);
   62    });
   63  
   64    it("shows the numbers behind it", () => {
   65      show();
   66      expect(screen.getByRole("heading", { level: 3, name
```

### Tool read_file

```
{"path":"packages/web/src/ForecastSection.tsx"}
```

→

```
    1  // The recurring income and bills, and the cash forecast built on them.
    2  import type { Cadence, CashForecast, Direction, Forecast, Recurring } from "@finapp/shared/forecast";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { ReactElement } from "react";
    5  import { categoryLabel, formatDay } from "./format.ts";
    6  
    7  const REPEATS: Record<Cadence, string> = {
    8    week: "Every week",
    9    "two-weeks": "Every 2 weeks",
   10    "half-month": "Twice a month",
   11    month: "Every month",
   12  };
   13  
   14  const UNAVAILABLE = {
   15    "no-cash-account": "Add a checking or savings account to see a forecast.",
   16    "short-history": "A forecast needs at least 30 days of transactions.",
   17  };
   18  
   19  /**
   20   * An amount as shown in the lists: formatCents(amountCents) for "in", and with a minus sign for
   21   * "out" (12000 gives "-$120.00"). amountCents is positive.
   22   */
   23  function signedAmount(direction: Direction, amountCents: number): string {
   24    if (direction === "in") {
   25      return formatCents(amountCents);
   26    }
   27    return formatCents(-amountCents);
   28  }
   29  
   30  /**
   31   * The inside of the forecast section when there is a forecast, as a fragment, in this order:
   32   * - <p className="note">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>
   33   * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)
   34   * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>
   35   * - <div className="table-scroll" tabIndex={0}> with <table aria-label="Cash forecast">: a <thead>
   36   *   row of <th scope="col">: By, Money in, Bills, Other spending, Cash left (all but By have
   37   *   className="amount"); a <tbody> with one <tr key={days}> per point: <th scope="row">
   38   *   formatDay(date)</th>, then four <td className="amount">: formatCents of inCents, billsCents,
   39   *   otherCents, balanceCents
   40   * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)
   41   * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,
   42   *   <p>Nothing recurring is expected.</p>, else a <div className="table-scroll" tabIndex={0}> with
   43   *   <table aria-label="Expected in the next 30 days">: <th scope="col"> Date, Name, Amount (Amount
   44   *   has className="amount"); one <tr> per upcoming item, in order (key: its index):
   45   *   <th scope="row">formatDay(date)</th>, <td>{name}</td>,
   46   *   <td className="amount">signedAmount(direction, amountCents)</td>
   47   * Names are bank text: only ever React text. No inline styles.
   48   */
   49  function ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {
   50    const { lowest, points, upcoming, assumptions } = forecast;
   51  
   52    return (
   53      <>
   54        <p className="note">An estimate for the 90 days after {formatDay(asOf)}.</p>
   55        <p className="total">Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>
   56        {lowest.balanceCents < 0 && <p className="total">You could run short of cash.</p>}
   57        <div className="table-scroll" tabIndex={0}>
   58          <table aria-label="Cash forecast">
   59            <thead>
   60              <tr>
   61                <th scope="col">By</th>
   62                <th scope="col" className="amount">Money in</th>
   63                <th scope="col" className="amount">Bills</th>
   64                <th scope="col" className="amount">Other spending</th>
   65                <th scope="col" className="amount">Cash left</th>
   66              </tr>
   67            </thead>
   68            <tbody>
   69              {points.map((p) => (
   70                <tr key={p.days}>
   71                  <th scope="row" className="date">{form
```

## Turn 3 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement each function:

1. **limit-summary** (`LimitSummary`): 
   - Takes `asOf` and `limit` props
   - First paragraph: "You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week." when daysLeft >= 7
   - When daysLeft < 7: "You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} until your next payday."
   - daysLeft of exactly 7 says "a week"
   - Second paragraph (only if shortfallCents > 0): "You are short by ${formatCents(shortfallCents)} for this pay period."
   - Third paragraph: "As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}."

2. **limit-numbers** (`LimitNumbers`):
   - Takes `limit` prop
   - <h3>The numbers behind it</h3>
   - Table with thead: Item, Amount
   - tbody with 6 rows: Expected income, Bills, Debt payments, Savings, Already spent, Left to spend
   - Each row: <th scope="row">label</th><td className="amount">value</td>
   - Below: <p>{`Left to spend is divided by ${days(daysLeft)}.`}</p>

3. **limit-counted** (`LimitItems`):
   - Takes `items` prop
   - <h3>What is counted this pay period</h3>
   - Table with thead: Date, Name, Type, Status, Amount (Amount has className="amount")
   - tbody with one tr per item, key: its index
   - Each row: <th scope="row" className="date">formatDay(date)</th>, <td className="name-cell">{name}</td>, <td>KINDS[kind]</td>, <td>"Expected" if expected else "Done"</td>, <td className="amount">: formatCents(amountCents) for "income", formatCents(-amountCents) for every other kind</td>

4. **limit-section** (`SpendingLimitSection`):
   - Takes `result` prop
   - <section aria-labelledby="spending-limit-heading"> with <h2 id="spending-limit-heading">Spending limit</h2>
   - If result.limit and result.asOf are not null: <LimitSummary asOf={asOf} limit={limit} />, <LimitNumbers limit={limit} />, <LimitItems items={limit.items} />, <h3>What this limit assumes</h3> and <ul> with <li> per assumption
   - Else <p>A spending limit needs income that repeats, such as a paycheck.</p>

Let me now write each function:

For `LimitSummary`:
```tsx
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  const { perDayCents, perWeekCents, shortfallCents, nextPayday, daysLeft, payer } = limit;
  
  return (
    <>
      <p className="total">
        {daysLeft < 7
          ? `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} until your next payday.`
          : `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}
      </p>
      {shortfallCents > 0 && (
        <p className="total">You are short by ${formatCents(shortfallCents)} for this pay period.</p>
      )}
      <p className="note">
        As of {formatDay(asOf)}. Next payday: {formatDay(nextPayday)}, in {days(daysLeft)}, from {payer}.
      </p>
    </>
  );
}
```

For `LimitNumbers`:
```tsx
function LimitNumbers({ limit }: { limit: SpendingLimit }): ReactElement {
  const { incomeCents, billsCents, debtCents, savingsCents, spentCents, leftCents, daysLeft } = limit;
  
  return (
    <>
      <h3>The numbers behind it</h3>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="The numbers behind it">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">Expected income</th><td className="amount">{formatCents(incomeCents)}</td></tr>
            <tr><th scope="row">Bills</th><td className="amount">{formatCents(-billsCents)}</td></tr>
            <tr><th scope="row">Debt payments</th><td className="amount">{formatCents(-debtCents)}</td></tr>
            <tr><th scope="row">Savings</th><td className="amount">{formatCents(-savingsCents)}</td></tr>
            <tr><th scope="row">Already spent</th><td className="amount">{formatCents(-spentCents)}</td></tr>
            <tr><th scope="row">Left to spend</th><td className="amount">{formatCents(leftCents)}</td></tr>
          </tbody>
        </table>
      </div>
      <p>Left to spend is divided by {days(daysLeft)}.</p>
    </>
  );
}
```

For `LimitItems`:
```tsx
function LimitItems({ items }: { items: LimitItem[] }): ReactElement {
  return (
    <>
      <h3>What is counted this pay period</h3>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="What is counted this pay period">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Name</th>
              <th scope="col">Type</th>
              <th scope="col">Status</th>
              <th scope="col" className="amount">Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx}>
                <th scope="row" className="date">{formatDay(item.date)}</th>
                <td className="name-cell">{item.name}</td>
                <td>{KINDS[item.kind]}</td>
                <td>{item.expected ? "Expected" : "Done"}</td>
                <td className="amount">
                  {item.kind === "income" ? formatCents(item.amountCents) : formatCents(-item.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
```

For `SpendingLimitSection`:
```tsx
export function SpendingLimitSection({ result }: { result: SpendingLimitResult }): ReactElement {
  if (result.limit && result.asOf) {
    const { limit, asOf } = result;
    return (
      <section aria-labelledby="spending-limit-heading">
        <h2 id="spending-limit-heading">Spending limit</h2>
        <LimitSummary asOf={asOf} limit={limit} />
        <LimitNumbers limit={limit} />
        <LimitItems items={limit.items} />
        <h3>What this limit assumes</h3>
        <ul>
          {limit.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </section>
    );
  }
  
  return (
    <section aria-labelledby="spending-limit-heading">
      <h2 id="spending-limit-heading">Spending limit</h2>
      <p>A spending limit needs income that repeats, such as a paycheck.</p>
    </section>
  );
}
```

Let me verify the test expectations once more:
- Test 1: `show()` renders `SpendingLimitSection` with `asOf: "2026-12-22"` and the limit. Expects "You can spend $80.00 a day, or $560.00 a week." and "As of Dec 22, 2026. Next payday: Jan 1, 2027, in 10 days, from Quillstone Design."
- Test 2: `show({ daysLeft: 3, perWeekCents: 24000 })` expects "You can spend $80.00 a day, or $240.00 until your next payday."

### Tool write_function

```
{"marker":"limit-summary","code":"function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {\n  const { perDayCents, perWeekCents, shortfallCents, nextPayday, daysLeft, payer } = limit;\n\n  return (\n    <>\n      <p className=\"total\">\n        {daysLeft < 7\n          ? `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} until your next payday.`\n          : `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}\n      </p>\n      {shortfallCents > 0 && (\n        <p className=\"total\">You are short by ${formatCents(shortfallCents)} for this pay period.</p>\n      )}\n      <p className=\"note\">\n        As of {formatDay(asOf)}. Next payday: {formatDay(nextPayday)}, in {days(daysLeft)}, from {payer}.\n      </p>\n    </>\n  );\n}"}
```

→

```
OK: wrote 29 lines between the limit-summary markers; still to write: limit-numbers, limit-counted, limit-section
```

### Tool write_function

```
{"marker":"limit-numbers","code":"function LimitNumbers({ limit }: { limit: SpendingLimit }): ReactElement {\n  const { incomeCents, billsCents, debtCents, savingsCents, spentCents, leftCents, daysLeft } = limit;\n\n  return (\n    <>\n      <h3>The numbers behind it</h3>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"The numbers behind it\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Item</th>\n              <th scope=\"col\" className=\"amount\">Amount</th>\n            </tr>\n          </thead>\n          <tbody>\n            <tr>\n              <th scope=\"row\">Expected income</th>\n              <td className=\"amount\">{formatCents(incomeCents)}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Bills</th>\n              <td className=\"amount\">{formatCents(-billsCents)}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Debt payments</th>\n              <td className=\"amount\">{formatCents(-debtCents)}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Savings</th>\n              <td className=\"amount\">{formatCents(-savingsCents)}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Already spent</th>\n              <td className=\"amount\">{formatCents(-spentCents)}</td>\n            </tr>\n            <tr>\n              <th scope=\"row\">Left to spend</th>\n              <td className=\"amount\">{formatCents(leftCents)}</td>\n            </tr>\n          </tbody>\n        </table>\n      </div>\n      <p>Left to spend is divided by {days(daysLeft)}.</p>\n    </>\n  );\n}"}
```

→

```
OK: wrote 58 lines between the limit-numbers markers; still to write: limit-counted, limit-section
```

### Tool write_function

```
{"marker":"limit-counted","code":"function LimitItems({ items }: { items: LimitItem[] }): ReactElement {\n  return (\n    <>\n      <h3>What is counted this pay period</h3>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"What is counted this pay period\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Date</th>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Type</th>\n              <th scope=\"col\">Status</th>\n              <th scope=\"col\" className=\"amount\">Amount</th>\n            </tr>\n          </thead>\n          <tbody>\n            {items.map((item, idx) => (\n              <tr key={idx}>\n                <th scope=\"row\" className=\"date\">{formatDay(item.date)}</th>\n                <td className=\"name-cell\">{item.name}</td>\n                <td>{KINDS[item.kind]}</td>\n                <td>{item.expected ? \"Expected\" : \"Done\"}</td>\n                <td className=\"amount\">\n                  {item.kind === \"income\" ? formatCents(item.amountCents) : formatCents(-item.amountCents)}\n                </td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </>\n  );\n}"}
```

→

```
OK: wrote 45 lines between the limit-counted markers; still to write: limit-section
```

### Tool write_function

```
{"marker":"limit-section","code":"export function SpendingLimitSection({ result }: { result: SpendingLimitResult }): ReactElement {\n  if (result.limit && result.asOf) {\n    const { limit, asOf } = result;\n    return (\n      <section aria-labelledby=\"spending-limit-heading\">\n        <h2 id=\"spending-limit-heading\">Spending limit</h2>\n        <LimitSummary asOf={asOf} limit={limit} />\n        <LimitNumbers limit={limit} />\n        <LimitItems items={limit.items} />\n        <h3>What this limit assumes</h3>\n        <ul>\n          {limit.assumptions.map((a) => (\n            <li key={a}>{a}</li>\n          ))}\n        </ul>\n      </section>\n    );\n  }\n\n  return (\n    <section aria-labelledby=\"spending-limit-heading\">\n      <h2 id=\"spending-limit-heading\">Spending limit</h2>\n      <p>A spending limit needs income that repeats, such as a paycheck.</p>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 34 lines between the limit-section markers; all functions written
```

## Stopped: every marker written
