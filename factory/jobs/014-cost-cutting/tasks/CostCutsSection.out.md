# implement CostCutsSection

target: packages/web/src/CostCutsSection.tsx
markers: cut-title, cuts-table, cost-cuts-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the necessary files to understand the types and helpers available.

### Tool read_file

```
{"path":"packages/shared/src/cost-cuts.ts"}
```

→

```
    1  // Where the user could cut costs and about how much each cut would save a month, worked out from
    2  // their labeled spending. Pure: nothing is stored, nothing reads the clock, and no input is
    3  // changed. Money is integer cents and never -0. Only types from schemas, so the web bundle has no
    4  // zod.
    5  import { flowOf } from "./cash-flow.ts";
    6  import { detectItems, type Cadence, type DetectedItem } from "./forecast.ts";
    7  import { spentByCategory } from "./plans.ts";
    8  import type { DataSet } from "./reports.ts";
    9  import type { Category, Transaction } from "./schemas.ts";
   10  
   11  export type CostCut = {
   12    kind: "subscription" | "category" | "fees";
   13    /** "subscriptions", the category compared, or "fees". */
   14    category: Category;
   15    /** The subscription's cleaned bank text; null for the other kinds. */
   16    name: string | null;
   17    /** A month now. */
   18    currentCents: number;
   19    /** A month after the cut; 0 for subscriptions and fees. */
   20    targetCents: number;
   21    /** Always currentCents - targetCents, always above 0. */
   22    savingCents: number;
   23    /** "YYYY-MM" that targetCents comes from; null except for "category". */
   24    lowestMonth: string | null;
   25  };
   26  export type CostCuts = {
   27    asOf: string | null;
   28    /** The full months compared, oldest first: 0, 2 or 3 of them. */
   29    months: string[];
   30    cuts: CostCut[];
   31    /** Sum of savingCents. */
   32    totalCents: number;
   33    /** Average unlabeled spending a month over `months`, at least 0. */
   34    unlabeledCents: number;
   35    assumptions: string[];
   36  };
   37  
   38  /** The only categories compared with their own lowest month. */
   39  const COMPARED = ["dining", "shopping", "entertainment"] as const;
   40  /** The smallest category saving shown. Subscriptions and fees have no minimum. */
   41  const MIN_CATEGORY_SAVING = 500;
   42  /** The newest full months compared, and the fewest that are enough. */
   43  const MAX_MONTHS = 3;
   44  const MIN_MONTHS = 2;
   45  const ASSUMPTIONS: readonly string[] = [
   46    "Assumes you cancel each subscription listed. The app can't tell which ones you use.",
   47    "Compares dining, shopping and entertainment with your own lowest recent month, not with other people's spending.",
   48    "Assumes fees can be avoided completely.",
   49    "Doesn't look at groceries, bills, travel, interest or categories you created.",
   50    "Finds only subscriptions that repeat at least monthly, not yearly ones.",
   51  ];
   52  
   53  // FACTORY:BEGIN monthly-amount
   54  /**
   55   * What a recurring amount comes to in a month, in whole cents. `every` is its cadence:
   56   * "month" gives amountCents as is; "half-month" amountCents * 2; "two-weeks"
   57   * Math.round(amountCents * 26 / 12); "week" Math.round(amountCents * 52 / 12). amountCents is a
   58   * positive integer. Throws nothing.
   59   */
   60  export function monthlyAmount(amountCents: number, every: Cadence): number {
   61    switch (every) {
   62      case "month":
   63        return amountCents;
   64      case "half-month":
   65        return amountCents * 2;
   66      case "two-weeks":
   67        return Math.round(amountCents * 26 / 12);
   68      case "week":
   69        return Math.round(amountCents * 52 / 12);
   70    }
   71  }
   72  // FACTORY:END monthly-amount
   73  
   74  // FACTORY:BEGIN full-months
   75  /**
   76   * The full calendar months to compare, as "YYYY-MM" strings, oldest first. They are every calendar
   77   * month strictly after the month of the earliest transaction date and strictly before the month of
   78   * `asOf` (a "YYYY-MM-DD" date, not before any transaction), months without transactions included,
   79   * across year ends ("2025-12" is followed by "2026-01"). Only the newest MAX_MONTHS are kept. If
   80   * fewer than
```

### Tool read_file

```
{"path":"packages/web/src/CostCutsSection.tsx"}
```

→

```
    1  // Where costs could be cut, and about how much each cut would save a month.
    2  import type { CostCut, CostCuts } from "@finapp/shared/cost-cuts";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { ReactElement } from "react";
    5  import { formatMonth } from "./format.ts";
    6  
    7  // FACTORY:BEGIN cut-title
    8  /**
    9   * What to cut, as one string: kind "subscription" gives `Cancel ${name}` (for example
   10   * "Cancel Streamhaven"); "category" gives `Spend less on ${category}, as in ${formatMonth(lowestMonth)}`
   11   * (for example "Spend less on dining, as in February 2026"; the category stays lowercase); "fees"
   12   * gives "Avoid fees". name is not null for a subscription and lowestMonth is not null for a
   13   * category. The name is bank text: returned unchanged.
   14   */
   15  function cutTitle(cut: CostCut): string {
   16    throw new Error("not implemented");
   17  }
   18  // FACTORY:END cut-title
   19  
   20  // FACTORY:BEGIN cuts-table
   21  /**
   22   * <div className="table-scroll" tabIndex={0}> holding <table aria-label="Ways to cut costs">:
   23   * a <thead> row of <th scope="col">: What to cut, Now, After, Saves (the last three have
   24   * className="amount"); a <tbody> with one <tr> per cut, in order (key: its index): first
   25   * <th scope="row" className="name-cell">{cutTitle(cut)}</th>, then three <td className="amount">:
   26   * formatCents of currentCents, targetCents and savingCents. Names are bank text: only ever React
   27   * text, never HTML. No inline styles.
   28   */
   29  function CutsTable({ cuts }: { cuts: CostCut[] }): ReactElement {
   30    throw new Error("not implemented");
   31  }
   32  // FACTORY:END cuts-table
   33  
   34  // FACTORY:BEGIN cost-cuts-section
   35  /**
   36   * <section aria-labelledby="cost-cuts-heading"> with
   37   * <h2 id="cost-cuts-heading">Ways to cut costs</h2> and then, in this order:
   38   * 1. with cuts (cuts.length > 0): <p className="total">You could save about $76.67 a month.</p>
   39   *    (formatCents(totalCents)); without: <p>No savings found in your labeled spending.</p>
   40   * 2. <p className="note">: if months is not empty, `Based on 3 full months, January 2026 to March 2026.`
   41   *    (months.length, then formatMonth of the first and of the last month); if it is empty,
   42   *    `Comparing categories and fees needs two full calendar months of transactions.`
   43   * 3. with cuts: <CutsTable cuts={cuts} />
   44   * 4. if unlabeledCents > 0: <p>About $20.00 a month of spending has no label, so it isn't looked at.
   45   *    Label it to improve this list.</p> (formatCents(unlabeledCents); one sentence pair, one space
   46   *    between them)
   47   * 5. with cuts: <h3>What these estimates assume</h3> and a <ul> with one <li> per assumption (key:
   48   *    the text), always visible (never hidden or in <details>).
   49   * Each sentence of text is one string. Throws nothing.
   50   */
   51  export function CostCutsSection({ costCuts }: { costCuts: CostCuts }): ReactElement {
   52    throw new Error("not implemented");
   53  }
   54  // FACTORY:END cost-cuts-section
```

### Tool read_file

```
{"path":"packages/web/src/cost-cuts.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // The "Ways to cut costs" section.
    3  import type { CostCuts } from "@finapp/shared/cost-cuts";
    4  import { cleanup, render, screen, within } from "@testing-library/react";
    5  import { afterEach, describe, expect, it } from "vitest";
    6  import { TOOL_PHRASES } from "./ChatSection.tsx";
    7  import { CostCutsSection } from "./CostCutsSection.tsx";
    8  
    9  const costCuts: CostCuts = {
   10    asOf: "2026-04-10",
   11    months: ["2026-01", "2026-02", "2026-03"],
   12    cuts: [
   13      { kind: "category", category: "dining", name: null, currentCents: 25000, targetCents: 20000, savingCents: 5000, lowestMonth: "2026-02" },
   14      { kind: "subscription", category: "subscriptions", name: "Streamhaven", currentCents: 1500, targetCents: 0, savingCents: 1500, lowestMonth: null },
   15      { kind: "fees", category: "fees", name: null, currentCents: 1167, targetCents: 0, savingCents: 1167, lowestMonth: null },
   16    ],
   17    totalCents: 7667,
   18    unlabeledCents: 2000,
   19    assumptions: ["First assumption.", "Second assumption."],
   20  };
   21  const show = (fields: Partial<CostCuts> = {}) => render(<CostCutsSection costCuts={{ ...costCuts, ...fields }} />);
   22  const UNLABELED = "About $20.00 a month of spending has no label, so it isn't looked at. Label it to improve this list.";
   23  const NEEDS_MONTHS = "Comparing categories and fees needs two full calendar months of transactions.";
   24  const NONE = "No savings found in your labeled spending.";
   25  
   26  afterEach(cleanup);
   27  
   28  describe("CostCutsSection", () => {
   29    it("has a chat phrase and shows the headline, the months and a row of each kind", () => {
   30      expect(TOOL_PHRASES.get_cost_cuts).toBe("Looked for ways to cut costs");
   31      const { container } = show();
   32      expect(screen.getByRole("region", { name: "Ways to cut costs" })).toBeTruthy();
   33      expect(screen.getByRole("heading", { level: 2, name: "Ways to cut costs" })).toBeTruthy();
   34      const total = screen.getByText("You could save about $76.67 a month.");
   35      expect(total.className).toBe("total");
   36      expect(screen.getByText("Based on 3 full months, January 2026 to March 2026.").className).toBe("note");
   37      const table = screen.getByRole("table", { name: "Ways to cut costs" });
   38      expect(table.parentElement?.className).toBe("table-scroll");
   39      expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["What to cut", "Now", "After", "Saves"]);
   40      expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(
   41        ["Spend less on dining, as in February 2026", "Cancel Streamhaven", "Avoid fees"],
   42      );
   43      const cells = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent));
   44      expect(cells).toEqual([["$250.00", "$200.00", "$50.00"], ["$15.00", "$0.00", "$15.00"], ["$11.67", "$0.00", "$11.67"]]);
   45      for (const cell of within(table).getAllByRole("cell")) expect(cell.className).toBe("amount");
   46      expect(screen.getByText(UNLABELED)).toBeTruthy();
   47      expect(screen.getByRole("heading", { level: 3, name: "What these estimates assume" })).toBeTruthy();
   48      expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(costCuts.assumptions);
   49      expect(container.querySelectorAll("details, [style]")).toHaveLength(0);
   50      const text = container.textContent ?? "";
   51      const order = ["You could save", "Based on", "Spend less", "About $20.00", "What these estimates assume"].map((t) => text.indexOf(t));
   52      expect(order).toEqual([...order].sort((a, b) => a - b));
   53    });
   54  
   55    it("says when nothing was found", () => {
   56      show({ cuts: [], totalCents: 0, unlabeledCents: 0 });
   57      expect(screen.getByText(NONE)
```

## Turn 2 (tool_calls)

### Thinking

Let me also check the SpendingLimitSection.tsx for reference on how similar sections are structured.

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
   17  /**
   18   * The headline, as a fragment, in this order:
   19   * - only if shortfallCents is 0: <p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>
   20   * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
   21   *   when daysLeft < 7 the sentence is instead
   22   *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:
   23   *   perWeekCents); daysLeft of exactly 7 says "a week";
   24   * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>
   25   * - <p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>
   26   * Each sentence is one string. Throws nothing.
   27   */
   28  function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
   29    const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;
   30  
   31    const weekText = daysLeft < 7 ? "until the end of the month" : "a week";
   32  
   33    return (
   34      <>
   35        {shortfallCents === 0 && (
   36          <p className="total">
   37            {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}
   38          </p>
   39        )}
   40        <p className="total">
   41          {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}
   42        </p>
   43        {shortfallCents > 0 && (
   44          <p className="total">
   45            {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}
   46          </p>
   47        )}
   48        <p className="note">
   49          {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}
   50        </p>
   51      </>
   52    );
   53  }
   54  
   55  /**
   56   * A fragment of:
   57   * - <h3>The numbers behind it</h3>
   58   * - <div className="table-scroll" tabIndex={0}> with <table aria-label="The numbers behind it">:
   59   *   a <thead> row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; a
   60   *   <tbody> with six rows, each <th scope="row">label</th><td className="amount">value</td>:
   61   *   "Expected income" formatCents(incomeCents); "Bills" formatCents(-billsCents);
   62   *   "Debt payments" formatCents(-debtCents); "Savings" formatCents(-savingsCents);
   63   *   "Already spent" formatCents(-spentCents); "Left to spend" formatCents(leftCents).
   64   *   (formatCents shows -0 as "$0.00".)
   65   * - below it <p>{`Left to spend is divided by ${days(daysLeft)}.`}</p> (one string)
   66   */
   67  function LimitNumbers({ limit }: { limit: SpendingLimit }): ReactElement {
   68    const { incomeCents, billsCents, debtCents, savingsCents, spentCents, leftCents, daysLeft } = limit;
   69  
   70    return (
   71      <>
   72        <h3>The numbers behind it</h3>
   73        <div className="table-scroll" tabIndex={0}>
   74          <table aria-label="The numbers behind it">
   75            <thead>
   76              <tr>
   77                <th scope
```

## Turn 3 (tool_calls)

### Thinking

Now I have all the context I need. Let me write the three functions:

1. `cutTitle` - returns a string based on the cut kind
2. `CutsTable` - renders a table of cuts
3. `CostCutsSection` - the main section component

Let me write them one by one.

### Tool write_function

```
{"marker":"cut-title","code":"/**\n * What to cut, as one string: kind \"subscription\" gives `Cancel ${name}` (for example\n * \"Cancel Streamhaven\"); \"category\" gives `Spend less on ${category}, as in ${formatMonth(lowestMonth)}`\n * (for example \"Spend less on dining, as in February 2026\"; the category stays lowercase); \"fees\"\n * gives \"Avoid fees\". name is not null for a subscription and lowestMonth is not null for a\n * category. The name is bank text: returned unchanged.\n */\nfunction cutTitle(cut: CostCut): string {\n  switch (cut.kind) {\n    case \"subscription\":\n      return `Cancel ${cut.name}`;\n    case \"category\":\n      return `Spend less on ${cut.category}, as in ${formatMonth(cut.lowestMonth!)}`;\n    case \"fees\":\n      return \"Avoid fees\";\n  }\n}"}
```

→

```
OK: wrote 17 lines between the cut-title markers; still to write: cuts-table, cost-cuts-section
```

### Tool write_function

```
{"marker":"cuts-table","code":"/**\n * <div className=\"table-scroll\" tabIndex={0}> holding <table aria-label=\"Ways to cut costs\">:\n * a <thead> row of <th scope=\"col\">: What to cut, Now, After, Saves (the last three have\n * className=\"amount\"); a <tbody> with one <tr> per cut, in order (key: its index): first\n * <th scope=\"row\" className=\"name-cell\">{cutTitle(cut)}</th>, then three <td className=\"amount\">:\n * formatCents of currentCents, targetCents and savingCents. Names are bank text: only ever React\n * text, never HTML. No inline styles.\n */\nfunction CutsTable({ cuts }: { cuts: CostCut[] }): ReactElement {\n  return (\n    <div className=\"table-scroll\" tabIndex={0}>\n      <table aria-label=\"Ways to cut costs\">\n        <thead>\n          <tr>\n            <th scope=\"col\">What to cut</th>\n            <th scope=\"col\" className=\"amount\">Now</th>\n            <th scope=\"col\" className=\"amount\">After</th>\n            <th scope=\"col\" className=\"amount\">Saves</th>\n          </tr>\n        </thead>\n        <tbody>\n          {cuts.map((cut, index) => (\n            <tr key={index}>\n              <th scope=\"row\" className=\"name-cell\">{cutTitle(cut)}</th>\n              <td className=\"amount\">{formatCents(cut.currentCents)}</td>\n              <td className=\"amount\">{formatCents(cut.targetCents)}</td>\n              <td className=\"amount\">{formatCents(cut.savingCents)}</td>\n            </tr>\n          ))}\n        </tbody>\n      </table>\n    </div>\n  );\n}"}
```

→

```
OK: wrote 34 lines between the cuts-table markers; still to write: cost-cuts-section
```

### Tool write_function

```
{"marker":"cost-cuts-section","code":"/**\n * <section aria-labelledby=\"cost-cuts-heading\"> with\n * <h2 id=\"cost-cuts-heading\">Ways to cut costs</h2> and then, in this order:\n * 1. with cuts (cuts.length > 0): <p className=\"total\">You could save about $76.67 a month.</p>\n *    (formatCents(totalCents)); without: <p>No savings found in your labeled spending.</p>\n * 2. <p className=\"note\">: if months is not empty, `Based on 3 full months, January 2026 to March 2026.`\n *    (months.length, then formatMonth of the first and of the last month); if it is empty,\n *    `Comparing categories and fees needs two full calendar months of transactions.`\n * 3. with cuts: <CutsTable cuts={cuts} />\n * 4. if unlabeledCents > 0: <p>About $20.00 a month of spending has no label, so it isn't looked at.\n *    Label it to improve this list.</p> (formatCents(unlabeledCents); one sentence pair, one space\n *    between them)\n * 5. with cuts: <h3>What these estimates assume</h3> and a <ul> with one <li> per assumption (key:\n *    the text), always visible (never hidden or in <details>).\n * Each sentence of text is one string. Throws nothing.\n */\nexport function CostCutsSection({ costCuts }: { costCuts: CostCuts }): ReactElement {\n  const { cuts, totalCents, unlabeledCents, months, assumptions } = costCuts;\n  const hasCuts = cuts.length > 0;\n\n  return (\n    <section aria-labelledby=\"cost-cuts-heading\">\n      <h2 id=\"cost-cuts-heading\">Ways to cut costs</h2>\n      {hasCuts\n        ? <p className=\"total\">{`You could save about ${formatCents(totalCents)} a month.`}</p>\n        : <p className=\"total\">No savings found in your labeled spending.</p>}\n      {months.length > 0\n        ? <p className=\"note\">{`Based on ${months.length} full months, ${formatMonth(months[0])} to ${formatMonth(months[months.length - 1])}.`}</p>\n        : <p className=\"note\">Comparing categories and fees needs two full calendar months of transactions.</p>}\n      {hasCuts && <CutsTable cuts={cuts} />}\n      {unlabeledCents > 0 && (\n        <p>{`About ${formatCents(unlabeledCents)} a month of spending has no label, so it isn't looked at. Label it to improve this list.`}</p>\n      )}\n      {hasCuts && (\n        <>\n          <h3>What these estimates assume</h3>\n          <ul>\n            {assumptions.map((a) => (\n              <li key={a}>{a}</li>\n            ))}\n          </ul>\n        </>\n      )}\n    </section>\n  );\n}"}
```

→

```
OK: wrote 46 lines between the cost-cuts-section markers; all functions written
```

## Stopped: every marker written
