# implement web

target: packages/web/src/ForecastSection.tsx
markers: signed-amount, forecast-details, recurring-table, forecast-section

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be implemented:

1. `signedAmount` - formats an amount based on direction ("in" or "out")
2. `ForecastDetails` - renders forecast details including a table and upcoming items
3. `RecurringTable` - renders a table of recurring income and bills
4. `ForecastSection` - main component that conditionally renders ForecastDetails and RecurringTable

Let me read the target file and the test file to understand the full context.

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
   19  // FACTORY:BEGIN signed-amount
   20  /**
   21   * An amount as shown in the lists: formatCents(amountCents) for "in", and with a minus sign for
   22   * "out" (12000 gives "-$120.00"). amountCents is positive.
   23   */
   24  function signedAmount(direction: Direction, amountCents: number): string {
   25    throw new Error("not implemented");
   26  }
   27  // FACTORY:END signed-amount
   28  
   29  // FACTORY:BEGIN forecast-details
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
   50    throw new Error("not implemented");
   51  }
   52  // FACTORY:END forecast-details
   53  
   54  // FACTORY:BEGIN recurring-table
   55  /**
   56   * <section aria-labelledby="recurring-heading">
   57   *   <h2 id="recurring-heading">Recurring income and bills</h2>
   58   *   <div className="table-scroll" tabIndex={0}> with <table aria-label="Recurring income and bills">:
   59   *   a <thead> row of <th scope="col">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount
   60   *   has className="amount"); a <tbody> with one <tr> per item, in order (key: direction and name):
   61   *   <th scope="row">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,
   62   *   <td className="amount">signedAmount(...), preceded by "about " in the same string when `varies`
   63   *   ("about $120.00", "about -$120.00")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>
   64   * Names are bank text: only ever React text. No inline styles.
   65   */
   66  function RecurringTable({ recurring }: { recurring: Recurring[] }): 
```

### Tool read_file

```
{"path":"packages/web/src/forecast.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC10: the forecast and recurring sections.
    3  import type { CashForecast, Forecast, Recurring } from "@finapp/shared/forecast";
    4  import { cleanup, render, screen, within } from "@testing-library/react";
    5  import { afterEach, describe, expect, it } from "vitest";
    6  import { TOOL_PHRASES } from "./ChatSection.tsx";
    7  import { ForecastSection } from "./ForecastSection.tsx";
    8  
    9  afterEach(cleanup);
   10  
   11  const HOSTILE = "<img src=x>";
   12  const item = (fields: Partial<Recurring>): Recurring => ({
   13    name: "Shop", direction: "out", category: "utilities", every: "month", amountCents: 12000, varies: false,
   14    lastDate: "2026-12-01", nextDate: "2027-01-01", ...fields,
   15  });
   16  const point = (days: number, date: string, balanceCents: number) => ({
   17    days, date, inCents: 100000, billsCents: 20000, otherCents: 3000, balanceCents,
   18  });
   19  const forecast: Forecast = {
   20    startCents: 50000,
   21    points: [point(30, "2027-01-21", 127000), point(60, "2027-02-20", 204000), point(90, "2027-03-22", 281000)],
   22    lowest: { date: "2027-01-14", balanceCents: 123456 },
   23    upcoming: [
   24      { date: "2027-01-01", name: HOSTILE, direction: "out", amountCents: 12000 },
   25      { date: "2027-01-01", name: "Employer", direction: "in", amountCents: 235000 },
   26    ],
   27    assumptions: ["First thing.", "Second thing."],
   28  };
   29  const full: CashForecast = {
   30    asOf: "2026-12-22", unavailable: null, forecast,
   31    recurring: [
   32      item({ name: "Employer", direction: "in", category: "income", every: "two-weeks", amountCents: 235000 }),
   33      item({ name: HOSTILE, every: "week", varies: true }),
   34      item({ name: "Twice", every: "half-month", category: null }),
   35      item({ name: "Monthly" }),
   36    ],
   37  };
   38  const cells = (name: string) =>
   39    within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
   40  
   41  describe("ForecastSection", () => {
   42    it("shows the estimate, the lowest point and the table", () => {
   43      render(<ForecastSection forecast={full} />);
   44      expect(TOOL_PHRASES.get_forecast).toBe("Looked at your cash forecast");
   45      expect(screen.getByRole("heading", { level: 2, name: "Cash forecast" })).toBeTruthy();
   46      expect(screen.getByText("An estimate for the 90 days after Dec 22, 2026.")).toBeTruthy();
   47      expect(screen.getByText("Lowest point: $1,234.56 on Jan 14, 2027.")).toBeTruthy();
   48      expect(screen.queryByText("You could run short of cash.")).toBeNull();
   49      expect(cells("Cash forecast")).toEqual([
   50        ["By", "Money in", "Bills", "Other spending", "Cash left"],
   51        ["Jan 21, 2027", "$1,000.00", "$200.00", "$30.00", "$1,270.00"],
   52        ["Feb 20, 2027", "$1,000.00", "$200.00", "$30.00", "$2,040.00"],
   53        ["Mar 22, 2027", "$1,000.00", "$200.00", "$30.00", "$2,810.00"],
   54      ]);
   55    });
   56  
   57    it("warns in words about a negative lowest point", () => {
   58      render(<ForecastSection forecast={{ ...full, forecast: { ...forecast, lowest: { date: "2027-01-14", balanceCents: -5 } } }} />);
   59      expect(screen.getByText("Lowest point: -$0.05 on Jan 14, 2027.")).toBeTruthy();
   60      expect(screen.getByText("You could run short of cash.")).toBeTruthy();
   61    });
   62  
   63    it("always shows the assumptions and the next 30 days", () => {
   64      const { container } = render(<ForecastSection forecast={full} />);
   65      expect(screen.getByRole("heading", { level: 3, name: "What this assumes" })).toBeTruthy();
   66      expect(screen.getByText("First thing.").tagName).toBe("LI");
   67      expect(screen.getByText("Second thing.").tagName).toBe("LI");
   68      expect(container.querySelector("details")).toBeNull();
   69      exp
```

### Tool read_file

```
{"path":"packages/web/src/CashFlowSection.tsx"}
```

→

```
    1  import type { MonthlyCashFlow } from "@finapp/shared/cash-flow";
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { ReactElement } from "react";
    4  import { formatMonth } from "./format.ts";
    5  
    6  /**
    7   * Money in and out per month, one row per item of `cashFlow`, in the given order:
    8   * <section aria-labelledby="cash-flow-heading">
    9   *   <h2 id="cash-flow-heading">Money in and out</h2>
   10   *   <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
   11   *   <div className="table-scroll" tabIndex={0}>
   12   *     <table aria-label="Money in and out">
   13   *       a <thead> row of <th scope="col">: Month, In, Out, Net (the last three className "amount")
   14   *       a <tbody> with one <tr> per month (key: month): <th scope="row">, then three
   15   *       <td className="amount"> with formatCents of inCents, outCents and netCents
   16   * The row header is formatMonth(month), followed by " (so far)" when `month` is the current
   17   * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).
   18   * No inline styles.
   19   */
   20  export function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
   21    const now = new Date();
   22    const currentYear = now.getFullYear();
   23    const currentMonth = now.getMonth();
   24  
   25    return (
   26      <section aria-labelledby="cash-flow-heading">
   27        <h2 id="cash-flow-heading">Money in and out</h2>
   28        <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
   29        <div className="table-scroll" tabIndex={0}>
   30          <table aria-label="Money in and out">
   31            <thead>
   32              <tr>
   33                <th scope="col">Month</th>
   34                <th scope="col" className="amount">In</th>
   35                <th scope="col" className="amount">Out</th>
   36                <th scope="col" className="amount">Net</th>
   37              </tr>
   38            </thead>
   39            <tbody>
   40              {cashFlow.map((item) => {
   41                const itemYear = Number(item.month.slice(0, 4));
   42                const itemMonth = Number(item.month.slice(5, 7)) - 1;
   43                const isCurrentMonth = itemYear === currentYear && itemMonth === currentMonth;
   44  
   45                return (
   46                  <tr key={item.month}>
   47                    <th scope="row">
   48                      {formatMonth(item.month)}{isCurrentMonth ? " (so far)" : ""}
   49                    </th>
   50                    <td className="amount">{formatCents(item.inCents)}</td>
   51                    <td className="amount">{formatCents(item.outCents)}</td>
   52                    <td className="amount">{formatCents(item.netCents)}</td>
   53                  </tr>
   54                );
   55              })}
   56            </tbody>
   57          </table>
   58        </div>
   59      </section>
   60    );
   61  }
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me implement each function:

1. **signedAmount**: For "in" direction, just use `formatCents(amountCents)`. For "out" direction, negate the amount and use `formatCents`.

2. **ForecastDetails**: Build a fragment with:
   - `<p className="note">` with the estimate text
   - `<p>` with lowest point info
   - `<p>You could run short of cash.</p>` if lowest.balanceCents < 0
   - `<div className="table-scroll" tabIndex={0}>` with forecast table
   - `<h3>What this assumes</h3>` with `<ul>` of assumptions
   - `<h3>Expected in the next 30 days</h3>` with either "Nothing recurring is expected." or a table

3. **RecurringTable**: Build a section with a recurring table

4. **ForecastSection**: Main component that conditionally renders ForecastDetails and RecurringTable

Let me look at the test cases more carefully:

For `signedAmount`:
- "in" with 12000 → "$120.00"
- "out" with 12000 → "-$120.00"

For `ForecastDetails`:
- The lowest point uses `formatCents(lowest.balanceCents)` which can be negative
- The warning about running short appears only when `lowest.balanceCents < 0`

For `RecurringTable`:
- When `varies` is true, prepend "about " to the signed amount
- The key for each row is `direction and name` - need to combine them

For `ForecastSection`:
- When `forecast.forecast` and `forecast.asOf` are not null, show ForecastDetails
- Otherwise, show UNAVAILABLE message
- Only show RecurringTable if recurring is not empty

Let me also check the test for HOSTILE content:
- `HOSTILE = "<img src=x>"` - this is bank text, should be rendered as text only


- The test expects `HOSTILE` to appear as text in the table cells, confirming it's rendered as plain text content.

Now I'll implement all four functions.

### Tool write_function

```
{"marker":"signed-amount","code":"// FACTORY:BEGIN signed-amount\n/**\n * An amount as shown in the lists: formatCents(amountCents) for \"in\", and with a minus sign for\n * \"out\" (12000 gives \"-$120.00\"). amountCents is positive.\n */\nfunction signedAmount(direction: Direction, amountCents: number): string {\n  if (direction === \"in\") {\n    return formatCents(amountCents);\n  }\n  return formatCents(-amountCents);\n}\n// FACTORY:END signed-amount"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"forecast-details","code":"// FACTORY:BEGIN forecast-details\n/**\n * The inside of the forecast section when there is a forecast, as a fragment, in this order:\n * - <p className=\"note\">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>\n * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)\n * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>\n * - <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Cash forecast\">: a <thead>\n *   row of <th scope=\"col\">: By, Money in, Bills, Other spending, Cash left (all but By have\n *   className=\"amount\"); a <tbody> with one <tr key={days}> per point: <th scope=\"row\">\n *   formatDay(date)</th>, then four <td className=\"amount\">: formatCents of inCents, billsCents,\n *   otherCents, balanceCents\n * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)\n * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,\n *   <p>Nothing recurring is expected.</p>, else a <div className=\"table-scroll\" tabIndex={0}> with\n *   <table aria-label=\"Expected in the next 30 days\">: <th scope=\"col\"> Date, Name, Amount (Amount\n *   has className=\"amount\"); one <tr> per upcoming item, in order (key: its index):\n *   <th scope=\"row\">formatDay(date)</th>, <td>{name}</td>,\n *   <td className=\"amount\">signedAmount(direction, amountCents)</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {\n  const { lowest, points, upcoming, assumptions } = forecast;\n\n  return (\n    <>\n      <p className=\"note\">An estimate for the 90 days after {formatDay(asOf)}.</p>\n      <p>Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>\n      {lowest.balanceCents < 0 && <p>You could run short of cash.</p>}\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Cash forecast\">\n          <thead>\n            <tr>\n              <th scope=\"col\">By</th>\n              <th scope=\"col\" className=\"amount\">Money in</th>\n              <th scope=\"col\" className=\"amount\">Bills</th>\n              <th scope=\"col\" className=\"amount\">Other spending</th>\n              <th scope=\"col\" className=\"amount\">Cash left</th>\n            </tr>\n          </thead>\n          <tbody>\n            {points.map((p) => (\n              <tr key={p.days}>\n                <th scope=\"row\">{formatDay(p.date)}</th>\n                <td className=\"amount\">{formatCents(p.inCents)}</td>\n                <td className=\"amount\">{formatCents(p.billsCents)}</td>\n                <td className=\"amount\">{formatCents(p.otherCents)}</td>\n                <td className=\"amount\">{formatCents(p.balanceCents)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n      <h3>What this assumes</h3>\n      <ul>\n        {assumptions.map((a) => (\n          <li key={a}>{a}</li>\n        ))}\n      </ul>\n      <h3>Expected in the next 30 days</h3>\n      {upcoming.length === 0 ? (\n        <p>Nothing recurring is expected.</p>\n      ) : (\n        <div className=\"table-scroll\" tabIndex={0}>\n          <table aria-label=\"Expected in the next 30 days\">\n            <thead>\n              <tr>\n                <th scope=\"col\">Date</th>\n                <th scope=\"col\">Name</th>\n                <th scope=\"col\" className=\"amount\">Amount</th>\n              </tr>\n            </thead>\n            <tbody>\n              {upcoming.map((item, idx) => (\n                <tr key={idx}>\n                  <th scope=\"row\">{formatDay(item.date)}</th>\n                  <td>{item.name}</td>\n                  <td className=\"amount\">{signedAmount(item.direction, item.amountCents)}</td>\n                </tr>\n              ))}\n 
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"recurring-table","code":"// FACTORY:BEGIN recurring-table\n/**\n * <section aria-labelledby=\"recurring-heading\">\n *   <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n *   <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Recurring income and bills\">:\n *   a <thead> row of <th scope=\"col\">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount\n *   has className=\"amount\"); a <tbody> with one <tr> per item, in order (key: direction and name):\n *   <th scope=\"row\">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,\n *   <td className=\"amount\">signedAmount(...), preceded by \"about \" in the same string when `varies`\n *   (\"about $120.00\", \"about -$120.00\")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction RecurringTable({ recurring }: { recurring: Recurring[] }): ReactElement {\n  return (\n    <section aria-labelledby=\"recurring-heading\">\n      <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Recurring income and bills\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Category</th>\n              <th scope=\"col\">Repeats</th>\n              <th scope=\"col\" className=\"amount\">Usual amount</th>\n              <th scope=\"col\">Last</th>\n              <th scope=\"col\">Next</th>\n            </tr>\n          </thead>\n          <tbody>\n            {recurring.map((item) => (\n              <tr key={`${item.direction}-${item.name}`}>\n                <th scope=\"row\">{item.name}</th>\n                <td>{categoryLabel(item.category)}</td>\n                <td>{REPEATS[item.every]}</td>\n                <td className=\"amount\">\n                  {item.varies ? `about ` : \"\"}{signedAmount(item.direction, item.amountCents)}\n                </td>\n                <td>{formatDay(item.lastDate)}</td>\n                <td>{formatDay(item.nextDate)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}\n// FACTORY:END recurring-table"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"forecast-section","code":"// FACTORY:BEGIN forecast-section\n/**\n * A fragment of:\n * 1. <section aria-labelledby=\"forecast-heading\"> with <h2 id=\"forecast-heading\">Cash forecast</h2>\n *    and then: if forecast.forecast and forecast.asOf are not null,\n *    <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />; else\n *    <p>{UNAVAILABLE[forecast.unavailable ?? \"short-history\"]}</p>.\n * 2. only if forecast.recurring is not empty: <RecurringTable recurring={forecast.recurring} />\n */\nexport function ForecastSection({ forecast }: { forecast: CashForecast }): ReactElement {\n  return (\n    <>\n      <section aria-labelledby=\"forecast-heading\">\n        <h2 id=\"forecast-heading\">Cash forecast</h2>\n        {forecast.forecast && forecast.asOf ? (\n          <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />\n        ) : (\n          <p>{UNAVAILABLE[forecast.unavailable ?? \"short-history\"]}</p>\n        )}\n      </section>\n      {forecast.recurring.length > 0 && <RecurringTable recurring={forecast.recurring} />}\n    </>\n  );\n}\n// FACTORY:END forecast-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite each function without those lines.

### Tool write_function

```
{"marker":"signed-amount","code":"/**\n * An amount as shown in the lists: formatCents(amountCents) for \"in\", and with a minus sign for\n * \"out\" (12000 gives \"-$120.00\"). amountCents is positive.\n */\nfunction signedAmount(direction: Direction, amountCents: number): string {\n  if (direction === \"in\") {\n    return formatCents(amountCents);\n  }\n  return formatCents(-amountCents);\n}"}
```

→

```
OK: wrote 10 lines between the signed-amount markers; still to write: forecast-details, recurring-table, forecast-section
```

### Tool write_function

```
{"marker":"forecast-details","code":"/**\n * The inside of the forecast section when there is a forecast, as a fragment, in this order:\n * - <p className=\"note\">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>\n * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)\n * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>\n * - <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Cash forecast\">: a <thead>\n *   row of <th scope=\"col\">: By, Money in, Bills, Other spending, Cash left (all but By have\n *   className=\"amount\"); a <tbody> with one <tr key={days}> per point: <th scope=\"row\">\n *   formatDay(date)</th>, then four <td className=\"amount\">: formatCents of inCents, billsCents,\n *   otherCents, balanceCents\n * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)\n * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,\n *   <p>Nothing recurring is expected.</p>, else a <div className=\"table-scroll\" tabIndex={0}> with\n *   <table aria-label=\"Expected in the next 30 days\">: <th scope=\"col\"> Date, Name, Amount (Amount\n *   has className=\"amount\"); one <tr> per upcoming item, in order (key: its index):\n *   <th scope=\"row\">formatDay(date)</th>, <td>{name}</td>,\n *   <td className=\"amount\">signedAmount(direction, amountCents)</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {\n  const { lowest, points, upcoming, assumptions } = forecast;\n\n  return (\n    <>\n      <p className=\"note\">An estimate for the 90 days after {formatDay(asOf)}.</p>\n      <p>Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>\n      {lowest.balanceCents < 0 && <p>You could run short of cash.</p>}\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Cash forecast\">\n          <thead>\n            <tr>\n              <th scope=\"col\">By</th>\n              <th scope=\"col\" className=\"amount\">Money in</th>\n              <th scope=\"col\" className=\"amount\">Bills</th>\n              <th scope=\"col\" className=\"amount\">Other spending</th>\n              <th scope=\"col\" className=\"amount\">Cash left</th>\n            </tr>\n          </thead>\n          <tbody>\n            {points.map((p) => (\n              <tr key={p.days}>\n                <th scope=\"row\">{formatDay(p.date)}</th>\n                <td className=\"amount\">{formatCents(p.inCents)}</td>\n                <td className=\"amount\">{formatCents(p.billsCents)}</td>\n                <td className=\"amount\">{formatCents(p.otherCents)}</td>\n                <td className=\"amount\">{formatCents(p.balanceCents)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n      <h3>What this assumes</h3>\n      <ul>\n        {assumptions.map((a) => (\n          <li key={a}>{a}</li>\n        ))}\n      </ul>\n      <h3>Expected in the next 30 days</h3>\n      {upcoming.length === 0 ? (\n        <p>Nothing recurring is expected.</p>\n      ) : (\n        <div className=\"table-scroll\" tabIndex={0}>\n          <table aria-label=\"Expected in the next 30 days\">\n            <thead>\n              <tr>\n                <th scope=\"col\">Date</th>\n                <th scope=\"col\">Name</th>\n                <th scope=\"col\" className=\"amount\">Amount</th>\n              </tr>\n            </thead>\n            <tbody>\n              {upcoming.map((item, idx) => (\n                <tr key={idx}>\n                  <th scope=\"row\">{formatDay(item.date)}</th>\n                  <td>{item.name}</td>\n                  <td className=\"amount\">{signedAmount(item.direction, item.amountCents)}</td>\n                </tr>\n              ))}\n            </tbody>\n          </ta
```

→

```
OK: wrote 85 lines between the forecast-details markers; still to write: recurring-table, forecast-section
```

### Tool write_function

```
{"marker":"recurring-table","code":"/**\n * <section aria-labelledby=\"recurring-heading\">\n *   <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n *   <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Recurring income and bills\">:\n *   a <thead> row of <th scope=\"col\">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount\n *   has className=\"amount\"); a <tbody> with one <tr> per item, in order (key: direction and name):\n *   <th scope=\"row\">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,\n *   <td className=\"amount\">signedAmount(...), preceded by \"about \" in the same string when `varies`\n *   (\"about $120.00\", \"about -$120.00\")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction RecurringTable({ recurring }: { recurring: Recurring[] }): ReactElement {\n  return (\n    <section aria-labelledby=\"recurring-heading\">\n      <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Recurring income and bills\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Category</th>\n              <th scope=\"col\">Repeats</th>\n              <th scope=\"col\" className=\"amount\">Usual amount</th>\n              <th scope=\"col\">Last</th>\n              <th scope=\"col\">Next</th>\n            </tr>\n          </thead>\n          <tbody>\n            {recurring.map((item) => (\n              <tr key={`${item.direction}-${item.name}`}>\n                <th scope=\"row\">{item.name}</th>\n                <td>{categoryLabel(item.category)}</td>\n                <td>{REPEATS[item.every]}</td>\n                <td className=\"amount\">\n                  {item.varies ? `about ` : \"\"}{signedAmount(item.direction, item.amountCents)}\n                </td>\n                <td>{formatDay(item.lastDate)}</td>\n                <td>{formatDay(item.nextDate)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 46 lines between the recurring-table markers; still to write: forecast-section
```

### Tool write_function

```
{"marker":"forecast-section","code":"/**\n * A fragment of:\n * 1. <section aria-labelledby=\"forecast-heading\"> with <h2 id=\"forecast-heading\">Cash forecast</h2>\n *    and then: if forecast.forecast and forecast.asOf are not null,\n *    <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />; else\n *    <p>{UNAVAILABLE[forecast.unavailable ?? \"short-history\"]}</p>.\n * 2. only if forecast.recurring is not empty: <RecurringTable recurring={forecast.recurring} />\n */\nexport function ForecastSection({ forecast }: { forecast: CashForecast }): ReactElement {\n  return (\n    <>\n      <section aria-labelledby=\"forecast-heading\">\n        <h2 id=\"forecast-heading\">Cash forecast</h2>\n        {forecast.forecast && forecast.asOf ? (\n          <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />\n        ) : (\n          <p>{UNAVAILABLE[forecast.unavailable ?? \"short-history\"]}</p>\n        )}\n      </section>\n      {forecast.recurring.length > 0 && <RecurringTable recurring={forecast.recurring} />}\n    </>\n  );\n}"}
```

→

```
OK: wrote 23 lines between the forecast-section markers; all functions written
```

## Stopped: every marker written
