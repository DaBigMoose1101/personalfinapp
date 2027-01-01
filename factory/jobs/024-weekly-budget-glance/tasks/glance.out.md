# implement glance

target: packages/web/src/GlanceSection.tsx
markers: glance-table, glance-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the context needed.

### Tool read_file

```
{"path":"packages/web/src/GlanceSection.tsx"}
```

→

```
    1  // This week's budget, what was spent and what is left, as the first thing on Home.
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { WeeklyBudget } from "@finapp/shared/weekly-budget";
    4  import type { ReactElement } from "react";
    5  import { formatDay, formatMonth } from "./format.ts";
    6  
    7  // FACTORY:BEGIN glance-table
    8  /**
    9   * <div className="table-scroll" tabIndex={0}> holding <table aria-label="At a glance">: a <thead>
   10   * row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; and a <tbody> of
   11   * rows, each <th scope="row">label</th><td className="amount">value</td>, in this order:
   12   * 1. "Budget this week": formatCents(budget.budgetCents), or the text None when week.budget is
   13   *    null. Always shown.
   14   * 2. "Spent so far": formatCents(week.spentCents). Always shown.
   15   * 3. Only with a budget: "Left this week", or "Over budget" if remainingCents < 0; the value is
   16   *    formatCents(Math.abs(remainingCents)). Exactly 0 is "Left this week" with "$0.00".
   17   * 4. Only with a budget and shortfallCents > 0: `Short for ${formatMonth(week.month)}` (one
   18   *    string): formatCents(shortfallCents).
   19   * No inline styles. Throws nothing.
   20   */
   21  function GlanceTable({ week }: { week: WeeklyBudget }): ReactElement {
   22    throw new Error("not implemented");
   23  }
   24  // FACTORY:END glance-table
   25  
   26  // FACTORY:BEGIN glance-section
   27  /**
   28   * <section aria-labelledby="glance-heading"> with <h2 id="glance-heading">At a glance</h2>, then
   29   * in this order (each sentence is ONE string, so one text node; dates with formatDay):
   30   * 1. <p>: "This week: Dec 28, 2026 to Dec 31, 2026." or, when firstDate === lastDate, "This week:
   31   *    Mar 1, 2026.". When fewer than 7 days are covered (firstDate to lastDate, both included) the
   32   *    same string continues with " Only the days in December 2026 count." (formatMonth(month)).
   33   *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.
   34   * 2. <GlanceTable week={week} />
   35   * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,
   36   *    because it needs income that repeats, such as a paycheck.</p>
   37   * 4. <p className="note">: "Newest bank data: Dec 30, 2026."; when newestDate < firstDate the
   38   *    same string continues with " Nothing from this week has arrived yet, so the amount spent may
   39   *    be too low.". When newestDate is null the whole text is "No transactions yet.".
   40   * No inline styles. Throws nothing.
   41   */
   42  export function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {
   43    throw new Error("not implemented");
   44  }
   45  // FACTORY:END glance-section
```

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
{"path":"packages/web/src/glance.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 024, AC11: the "At a glance" section.
    3  import type { WeeklyBudget } from "@finapp/shared/weekly-budget";
    4  import { cleanup, render, screen, within } from "@testing-library/react";
    5  import { afterEach, describe, expect, it } from "vitest";
    6  import { GlanceSection } from "./GlanceSection.tsx";
    7  
    8  afterEach(cleanup);
    9  
   10  type Budget = NonNullable<WeeklyBudget["budget"]>;
   11  const budget: Budget = { leftAtStartCents: 280000, daysLeft: 11, days: 7, budgetCents: 10000, remainingCents: 7500, shortfallCents: 0 };
   12  const WEEK: WeeklyBudget = {
   13    month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: "2026-12-22", spentCents: 2500, budget,
   14  };
   15  const show = (fields: Partial<WeeklyBudget> = {}) => render(<GlanceSection week={{ ...WEEK, ...fields }} />);
   16  const rows = () =>
   17    within(screen.getByRole("table", { name: "At a glance" })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
   18  const paragraphs = (container: HTMLElement) => [...container.querySelectorAll("p")].map((p) => p.textContent);
   19  const NO_BUDGET = "There is no weekly budget, because it needs income that repeats, such as a paycheck.";
   20  
   21  describe("GlanceSection", () => {
   22    it("shows a full week with money left", () => {
   23      const { container } = show();
   24      expect(screen.getByRole("region", { name: "At a glance" })).toBeTruthy();
   25      expect(screen.getByRole("heading", { level: 2, name: "At a glance" }).id).toBe("glance-heading");
   26      expect(rows()).toEqual([["Item", "Amount"], ["Budget this week", "$100.00"], ["Spent so far", "$25.00"], ["Left this week", "$75.00"]]);
   27      expect(paragraphs(container)).toEqual(["This week: Dec 21, 2026 to Dec 27, 2026.", "Newest bank data: Dec 22, 2026."]);
   28      expect(container.querySelector("p.note")!.textContent).toBe("Newest bank data: Dec 22, 2026.");
   29      for (const p of container.querySelectorAll("p")) expect(p.childNodes).toHaveLength(1);
   30      const wrap = screen.getByRole("table").parentElement!;
   31      expect([wrap.className, wrap.getAttribute("tabindex")]).toEqual(["table-scroll", "0"]);
   32      for (const row of screen.getAllByRole("row").slice(1)) {
   33        expect([row.children[0]!.tagName, row.children[0]!.getAttribute("scope"), row.children[1]!.className]).toEqual(["TH", "row", "amount"]);
   34      }
   35      expect(container.querySelectorAll("[style]")).toHaveLength(0);
   36    });
   37  
   38    it("says exactly nothing is left", () => {
   39      show({ spentCents: 10000, budget: { ...budget, remainingCents: 0 } });
   40      expect(rows()[3]).toEqual(["Left this week", "$0.00"]);
   41    });
   42  
   43    it("says over budget in words", () => {
   44      show({ spentCents: 12000, budget: { ...budget, remainingCents: -2000 } });
   45      expect(rows().slice(3)).toEqual([["Over budget", "$20.00"]]);
   46    });
   47  
   48    it("shows the month's shortfall", () => {
   49      show({ budget: { ...budget, budgetCents: 0, remainingCents: -2500, shortfallCents: 20500 } });
   50      expect(rows().slice(1)).toEqual([
   51        ["Budget this week", "$0.00"], ["Spent so far", "$25.00"], ["Over budget", "$25.00"], ["Short for December 2026", "$205.00"],
   52      ]);
   53    });
   54  
   55    it("explains there is no budget without income", () => {
   56      const { container } = show({ budget: null });
   57      expect(rows().slice(1)).toEqual([["Budget this week", "None"], ["Spent so far", "$25.00"]]);
   58      expect(paragraphs(container)).toEqual(["This week: Dec 21, 2026 to Dec 27, 2026.", NO_BUDGET, "Newest bank data: Dec 22, 2026."]);
   59    });
   60  
   61    it("says there are no transactions", () => {
   62      const { container } = show({ budget: null, newestDate: null, spentCents: 0 });
   63      expect(
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture. Let me also check the format.ts file to understand the helper functions:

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

## Turn 3 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement both functions.

For `GlanceTable`:
- `<div className="table-scroll" tabIndex={0}>` wrapping a `<table aria-label="At a glance">`
- `<thead>` with one row: `<th scope="col">Item</th>`, `<th scope="col" className="amount">Amount</th>`
- `<tbody>` with rows:
  1. "Budget this week": `formatCents(budget.budgetCents)` or "None" when week.budget is null. Always shown.
  2. "Spent so far": `formatCents(week.spentCents)`. Always shown.
  3. Only with a budget: "Left this week" or "Over budget" if remainingCents < 0; value is `formatCents(Math.abs(remainingCents))`. Exactly 0 is "Left this week" with "$0.00".
  4. Only with a budget and shortfallCents > 0: label `Short for ${formatMonth(week.month)}`, value `formatCents(shortfallCents)`.

For `GlanceSection`:
- `<section aria-labelledby="glance-heading">` with `<h2 id="glance-heading">At a glance</h2>`
- Then in order:
  1. `<p>`: "This week: Dec 28, 2026 to Dec 31, 2026." or "This week: Mar 1, 2026." when firstDate === lastDate. When fewer than 7 days are covered (firstDate to lastDate, both included), the same string continues with " Only the days in December 2026 count." (formatMonth(month)).
  2. `<GlanceTable week={week} />`
  3. Only when week.budget is null AND newestDate is not null: `<p>There is no weekly budget, because it needs income that repeats, such as a paycheck.</p>`
  4. `<p className="note">`: "Newest bank data: Dec 30, 2026."; when newestDate < firstDate the same string continues with " Nothing from this week has arrived yet, so the amount spent may be too low.". When newestDate is null the whole text is "No transactions yet.".

Let me count days between firstDate and lastDate. The number of days is calculated from the dates (UTC). I need to parse YYYY-MM-DD and compute the difference.

For the day count:
```ts
const firstParts = week.firstDate.split("-");
const lastParts = week.lastDate.split("-");
const firstDay = new Date(Date.UTC(+firstParts[0], +firstParts[1] - 1, +firstParts[2]));
const lastDay = new Date(Date.UTC(+lastParts[0], +lastParts[1] - 1, +lastParts[2]));
const dayCount = Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;
```

Now let me write the functions:

### Tool write_function

```
{"marker":"glance-table","code":"// FACTORY:BEGIN glance-table\n/**\n * <div className=\"table-scroll\" tabIndex={0}> holding <table aria-label=\"At a glance\">: a <thead>\n * row <th scope=\"col\">Item</th>, <th scope=\"col\" className=\"amount\">Amount</th>; and a <tbody> of\n * rows, each <th scope=\"row\">label</th><td className=\"amount\">value</td>, in this order:\n * 1. \"Budget this week\": formatCents(budget.budgetCents), or the text None when week.budget is\n *    null. Always shown.\n * 2. \"Spent so far\": formatCents(week.spentCents). Always shown.\n * 3. Only with a budget: \"Left this week\", or \"Over budget\" if remainingCents < 0; the value is\n *    formatCents(Math.abs(remainingCents)). Exactly 0 is \"Left this week\" with \"$0.00\".\n * 4. Only with a budget and shortfallCents > 0: `Short for ${formatMonth(week.month)}` (one\n *    string): formatCents(shortfallCents).\n * No inline styles. Throws nothing.\n */\nfunction GlanceTable({ week }: { week: WeeklyBudget }): ReactElement {\n  const { budget, spentCents } = week;\n\n  const rows: { label: string; value: string }[] = [\n    {\n      label: \"Budget this week\",\n      value: budget ? formatCents(budget.budgetCents) : \"None\",\n    },\n    {\n      label: \"Spent so far\",\n      value: formatCents(spentCents),\n    },\n  ];\n\n  if (budget) {\n    const { remainingCents, shortfallCents } = budget;\n    rows.push({\n      label: remainingCents < 0 ? \"Over budget\" : \"Left this week\",\n      value: formatCents(Math.abs(remainingCents)),\n    });\n\n    if (shortfallCents > 0) {\n      rows.push({\n        label: `Short for ${formatMonth(week.month)}`,\n        value: formatCents(shortfallCents),\n      });\n    }\n  }\n\n  return (\n    <div className=\"table-scroll\" tabIndex={0}>\n      <table aria-label=\"At a glance\">\n        <thead>\n          <tr>\n            <th scope=\"col\">Item</th>\n            <th scope=\"col\" className=\"amount\">\n              Amount\n            </th>\n          </tr>\n        </thead>\n        <tbody>\n          {rows.map((row, i) => (\n            <tr key={i}>\n              <th scope=\"row\">{row.label}</th>\n              <td className=\"amount\">{row.value}</td>\n            </tr>\n          ))}\n        </tbody>\n      </table>\n    </div>\n  );\n}\n// FACTORY:END glance-table"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"glance-section","code":"// FACTORY:BEGIN glance-section\n/**\n * <section aria-labelledby=\"glance-heading\"> with <h2 id=\"glance-heading\">At a glance</h2>, then\n * in this order (each sentence is ONE string, so one text node; dates with formatDay):\n * 1. <p>: \"This week: Dec 28, 2026 to Dec 31, 2026.\" or, when firstDate === lastDate, \"This week:\n *    Mar 1, 2026.\". When fewer than 7 days are covered (firstDate to lastDate, both included) the\n *    same string continues with \" Only the days in December 2026 count.\" (formatMonth(month)).\n *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.\n * 2. <GlanceTable week={week} />\n * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,\n *    because it needs income that repeats, such as a paycheck.</p>\n * 4. <p className=\"note\">: \"Newest bank data: Dec 30, 2026.\"; when newestDate < firstDate the\n *    same string continues with \" Nothing from this week has arrived yet, so the amount spent may\n *    be too low.\". When newestDate is null the whole text is \"No transactions yet.\".\n * No inline styles. Throws nothing.\n */\nexport function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {\n  const { firstDate, lastDate, month, newestDate, budget } = week;\n\n  // Calculate number of days covered (both inclusive, UTC)\n  const [fy, fm, fd] = firstDate.split(\"-\").map(Number);\n  const [ly, lm, ld] = lastDate.split(\"-\").map(Number);\n  const firstDay = new Date(Date.UTC(fy, fm - 1, fd));\n  const lastDay = new Date(Date.UTC(ly, lm - 1, ld));\n  const dayCount =\n    Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;\n\n  // Paragraph 1: week date range\n  let weekText: string;\n  if (firstDate === lastDate) {\n    weekText = `This week: ${formatDay(firstDate)}.`;\n  } else {\n    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;\n  }\n  if (dayCount < 7) {\n    weekText += ` Only the days in ${formatMonth(month)} count.`;\n  }\n\n  // Paragraph 4: newest bank data\n  let noteText: string;\n  if (newestDate === null) {\n    noteText = \"No transactions yet.\";\n  } else {\n    noteText = `Newest bank data: ${formatDay(newestDate)}.`;\n    if (newestDate < firstDate) {\n      noteText += \" Nothing from this week has arrived yet, so the amount spent may be too low.\";\n    }\n  }\n\n  return (\n    <section aria-labelledby=\"glance-heading\">\n      <h2 id=\"glance-heading\">At a glance</h2>\n      <p>{weekText}</p>\n      <GlanceTable week={week} />\n      {budget === null && newestDate !== null && (\n        <p>\n          There is no weekly budget, because it needs income that repeats, such as a paycheck.\n        </p>\n      )}\n      <p className=\"note\">{noteText}</p>\n    </section>\n  );\n}\n// FACTORY:END glance-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the functions without those lines.

### Tool write_function

```
{"code":"/**\n * <div className=\"table-scroll\" tabIndex={0}> holding <table aria-label=\"At a glance\">: a <thead>\n * row <th scope=\"col\">Item</th>, <th scope=\"col\" className=\"amount\">Amount</th>; and a <tbody> of\n * rows, each <th scope=\"row\">label</th><td className=\"amount\">value</td>, in this order:\n * 1. \"Budget this week\": formatCents(budget.budgetCents), or the text None when week.budget is\n *    null. Always shown.\n * 2. \"Spent so far\": formatCents(week.spentCents). Always shown.\n * 3. Only with a budget: \"Left this week\", or \"Over budget\" if remainingCents < 0; the value is\n *    formatCents(Math.abs(remainingCents)). Exactly 0 is \"Left this week\" with \"$0.00\".\n * 4. Only with a budget and shortfallCents > 0: `Short for ${formatMonth(week.month)}` (one\n *    string): formatCents(shortfallCents).\n * No inline styles. Throws nothing.\n */\nfunction GlanceTable({ week }: { week: WeeklyBudget }): ReactElement {\n  const { budget, spentCents } = week;\n\n  const rows: { label: string; value: string }[] = [\n    {\n      label: \"Budget this week\",\n      value: budget ? formatCents(budget.budgetCents) : \"None\",\n    },\n    {\n      label: \"Spent so far\",\n      value: formatCents(spentCents),\n    },\n  ];\n\n  if (budget) {\n    const { remainingCents, shortfallCents } = budget;\n    rows.push({\n      label: remainingCents < 0 ? \"Over budget\" : \"Left this week\",\n      value: formatCents(Math.abs(remainingCents)),\n    });\n\n    if (shortfallCents > 0) {\n      rows.push({\n        label: `Short for ${formatMonth(week.month)}`,\n        value: formatCents(shortfallCents),\n      });\n    }\n  }\n\n  return (\n    <div className=\"table-scroll\" tabIndex={0}>\n      <table aria-label=\"At a glance\">\n        <thead>\n          <tr>\n            <th scope=\"col\">Item</th>\n            <th scope=\"col\" className=\"amount\">\n              Amount\n            </th>\n          </tr>\n        </thead>\n        <tbody>\n          {rows.map((row, i) => (\n            <tr key={i}>\n              <th scope=\"row\">{row.label}</th>\n              <td className=\"amount\">{row.value}</td>\n            </tr>\n          ))}\n        </tbody>\n      </table>\n    </div>\n  );\n}","marker":"glance-table"}
```

→

```
OK: wrote 65 lines between the glance-table markers; still to write: glance-section
```

### Tool write_function

```
{"code":"/**\n * <section aria-labelledby=\"glance-heading\"> with <h2 id=\"glance-heading\">At a glance</h2>, then\n * in this order (each sentence is ONE string, so one text node; dates with formatDay):\n * 1. <p>: \"This week: Dec 28, 2026 to Dec 31, 2026.\" or, when firstDate === lastDate, \"This week:\n *    Mar 1, 2026.\". When fewer than 7 days are covered (firstDate to lastDate, both included) the\n *    same string continues with \" Only the days in December 2026 count.\" (formatMonth(month)).\n *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.\n * 2. <GlanceTable week={week} />\n * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,\n *    because it needs income that repeats, such as a paycheck.</p>\n * 4. <p className=\"note\">: \"Newest bank data: Dec 30, 2026.\"; when newestDate < firstDate the\n *    same string continues with \" Nothing from this week has arrived yet, so the amount spent may\n *    be too low.\". When newestDate is null the whole text is \"No transactions yet.\".\n * No inline styles. Throws nothing.\n */\nexport function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {\n  const { firstDate, lastDate, month, newestDate, budget } = week;\n\n  // Calculate number of days covered (both inclusive, UTC)\n  const [fy, fm, fd] = firstDate.split(\"-\").map(Number);\n  const [ly, lm, ld] = lastDate.split(\"-\").map(Number);\n  const firstDay = new Date(Date.UTC(fy, fm - 1, fd));\n  const lastDay = new Date(Date.UTC(ly, lm - 1, ld));\n  const dayCount =\n    Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;\n\n  // Paragraph 1: week date range\n  let weekText: string;\n  if (firstDate === lastDate) {\n    weekText = `This week: ${formatDay(firstDate)}.`;\n  } else {\n    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;\n  }\n  if (dayCount < 7) {\n    weekText += ` Only the days in ${formatMonth(month)} count.`;\n  }\n\n  // Paragraph 4: newest bank data\n  let noteText: string;\n  if (newestDate === null) {\n    noteText = \"No transactions yet.\";\n  } else {\n    noteText = `Newest bank data: ${formatDay(newestDate)}.`;\n    if (newestDate < firstDate) {\n      noteText += \" Nothing from this week has arrived yet, so the amount spent may be too low.\";\n    }\n  }\n\n  return (\n    <section aria-labelledby=\"glance-heading\">\n      <h2 id=\"glance-heading\">At a glance</h2>\n      <p>{weekText}</p>\n      <GlanceTable week={week} />\n      {budget === null && newestDate !== null && (\n        <p>\n          There is no weekly budget, because it needs income that repeats, such as a paycheck.\n        </p>\n      )}\n      <p className=\"note\">{noteText}</p>\n    </section>\n  );\n}","marker":"glance-section"}
```

→

```
OK: wrote 62 lines between the glance-section markers; all functions written
```

## Stopped: every marker written
