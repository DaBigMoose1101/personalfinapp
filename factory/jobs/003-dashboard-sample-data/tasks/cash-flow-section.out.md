# implement cash-flow-section

target: packages/web/src/CashFlowSection.tsx
markers: cash-flow-section

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/web/src/CashFlowSection.tsx`
2. Marker: `cash-flow-section`
3. I need to implement the `CashFlowSection` function

From the doc comment, I need to:
- Create a section with aria-labelledby="cash-flow-heading"
- Add an h2 with id="cash-flow-heading" and text "Money in and out"
- Add a p with className "note" and the specified text
- Add a div with className "table-scroll" and tabIndex={0}
- Add a table with aria-label="Money in and out"
- Thead with a tr containing th elements: "Month", "In", "Out", "Net" (last three have className "amount")
- Tbody with one tr per month (key: month):
  - th scope="row" with formatMonth(month) + " (so far)" if it's the current month
  - Three td elements with className "amount" containing formatCents(inCents), formatCents(outCents), formatCents(netCents)

I need to check what's already in the file and what helpers are available. Let me read the file first.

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
    6  // FACTORY:BEGIN cash-flow-section
    7  /**
    8   * Money in and out per month, one row per item of `cashFlow`, in the given order:
    9   * <section aria-labelledby="cash-flow-heading">
   10   *   <h2 id="cash-flow-heading">Money in and out</h2>
   11   *   <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
   12   *   <div className="table-scroll" tabIndex={0}>
   13   *     <table aria-label="Money in and out">
   14   *       a <thead> row of <th scope="col">: Month, In, Out, Net (the last three className "amount")
   15   *       a <tbody> with one <tr> per month (key: month): <th scope="row">, then three
   16   *       <td className="amount"> with formatCents of inCents, outCents and netCents
   17   * The row header is formatMonth(month), followed by " (so far)" when `month` is the current
   18   * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).
   19   * No inline styles.
   20   */
   21  export function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
   22    throw new Error("not implemented");
   23  }
   24  // FACTORY:END cash-flow-section
```

### Tool read_file

```
{"path":"packages/web/src/App.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    3  import type { Account } from "@finapp/shared/schemas";
    4  import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  
    8  const TOKEN = "ab".repeat(32);
    9  
   10  const account = (id: string, name: string, type: Account["type"], balanceCents: number): Account => ({
   11    id, name, institution: `${name} Bank`, type, balanceCents, creditLimitCents: null,
   12  });
   13  
   14  const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
   15    id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100 - n, description: `BANK TEXT ${n}`,
   16    merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, category: "dining", ...fields,
   17  });
   18  
   19  const OVERVIEW: Overview = {
   20    accounts: [
   21      account("chk", "Everyday", "checking", 123456),
   22      account("sav", "Rainy", "savings", 600000),
   23      account("card", "Rewards", "credit", -300000),
   24      account("loan", "Auto", "loan", -100),
   25    ],
   26    transactions: [
   27      tx(1, { pending: true, accountId: "card" }),
   28      tx(2, { merchant: null, category: null, accountId: "gone" }),
   29      tx(3, { merchant: null, description: "" }),
   30      tx(4, { merchant: null, description: "<img src=x>", amountCents: 250000, category: "card_payment" }),
   31    ],
   32    cashFlow: [
   33      { month: "2026-12", inCents: 500000, outCents: 200000, netCents: 300000 },
   34      { month: "2026-11", inCents: 0, outCents: -400, netCents: 400 },
   35    ],
   36  };
   37  
   38  const many = (count: number): Overview => ({
   39    ...OVERVIEW,
   40    transactions: Array.from({ length: count }, (_, i) => tx(i + 1)),
   41  });
   42  
   43  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   44  const json = (value: unknown) => new Response(JSON.stringify(value));
   45  
   46  beforeEach(() => {
   47    vi.useFakeTimers({ toFake: ["Date"] });
   48    vi.setSystemTime(new Date(2026, 11, 22, 12));
   49    fetchMock.mockReset();
   50    vi.stubGlobal("fetch", fetchMock);
   51  });
   52  
   53  afterEach(() => {
   54    cleanup();
   55    vi.unstubAllGlobals();
   56    vi.useRealTimers();
   57  });
   58  
   59  async function loaded(overview: Overview = OVERVIEW) {
   60    fetchMock.mockImplementation(async () => json(overview));
   61    const view = render(<App token={TOKEN} />);
   62    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   63    return view;
   64  }
   65  
   66  const table = (name: string) => screen.getByRole("table", { name });
   67  /** The body rows of a table, each as the text of its cells. */
   68  const rows = (name: string) =>
   69    within(table(name))
   70      .getAllByRole("row")
   71      .slice(1)
   72      .map((row) => [...row.children].map((cell) => cell.textContent ?? ""));
   73  
   74  describe("App states", () => {
   75    it("has one h1 with the app name, in the header", () => {
   76      render(<App token={null} />);
   77      const headings = screen.getAllByRole("heading", { level: 1 });
   78      expect(headings).toHaveLength(1);
   79      expect(headings[0]?.textContent).toBe("Personal Finance");
   80      expect(headings[0]?.closest("header")).not.toBeNull();
   81    });
   82  
   83    function expectLocked() {
   84      expect(screen.getByRole("heading", { level: 2, name: "Open the link from your terminal" })).toBeTruthy();
   85      expect(screen.getByText("Run npm start, then open the full address it prints.")).toBeTruthy();
   86    }
   87  
   88    it("without a token, says to open the link and makes no request", () => {
   89      rend
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Looking at the test:

```javascript
it("shows money in and out per month, marking the current month", async () => {
  await loaded();
  expect(rows("Money in and out")).toEqual([
    ["December 2026 (so far)", "$5,000.00", "$2,000.00", "$3,000.00"],
    ["November 2026", "$0.00", "-$4.00", "$4.00"],
  ]);
  expect(
    screen.getByText("Moves between your own accounts, including card and loan payments, aren't counted. Interest is."),
  ).toBeTruthy();
});
```

The test uses `vi.setSystemTime(new Date(2026, 11, 22, 12))` which sets the current date to December 2026. So "December 2026" is the current month and should have "(so far)" appended.

The `rows` function extracts textContent from cells. The row header is the first cell (th scope="row"), followed by three td cells.

Now let me implement the `CashFlowSection` function:

```tsx
export function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  
  return (
    <section aria-labelledby="cash-flow-heading">
      <h2 id="cash-flow-heading">Money in and out</h2>
      <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Money in and out">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" className="amount">In</th>
              <th scope="col" className="amount">Out</th>
              <th scope="col" className="amount">Net</th>
            </tr>
          </thead>
          <tbody>
            {cashFlow.map((item) => {
              const [yearStr, monthStr] = item.month.split("-");
              const itemYear = parseInt(yearStr, 10);
              const itemMonth = parseInt(monthStr, 10);
              const isCurrentMonth = itemYear === currentYear && itemMonth === currentMonth;
              
              return (
                <tr key={item.month}>
                  <th scope="row">
                    {formatMonth(item.month)}{isCurrentMonth ? " (so far)" : ""}
                  </th>
                  <td className="amount">{formatCents(item.inCents)}</td>
                  <td className="amount">{formatCents(item.outCents)}</td>
                  <td className="amount">{formatCents(item.netCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
```

Wait, I need to be careful about the month comparison. The month format is "2026-12", so monthStr is "12" which parseInt("12", 10) = 12. But JavaScript's getMonth() returns 0-11 (0 for January). So December would be 11.

Let me check: the test sets `new Date(2026, 11, 22, 12)` which is December 2026 (month 11 in JS). The cashFlow has `month: "2026-12"`. So I need to convert the month string to 0-indexed.

Actually, let me re-read: `month: "2026-12"`. When I split by "-", I get "2026" and "12". parseInt("12", 10) = 12. But JS getMonth() for December returns 11. So I need to subtract 1.

Let me fix:
```tsx
const itemMonth = parseInt(monthStr, 10) - 1;
```

That should work. December (12) - 1 = 11, which matches getMonth() returning 11 for December.

Let me write the complete function.

### Tool write_function

```
{"marker":"cash-flow-section","code":"// FACTORY:BEGIN cash-flow-section\n/**\n * Money in and out per month, one row per item of `cashFlow`, in the given order:\n * <section aria-labelledby=\"cash-flow-heading\">\n *   <h2 id=\"cash-flow-heading\">Money in and out</h2>\n *   <p className=\"note\">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>\n *   <div className=\"table-scroll\" tabIndex={0}>\n *     <table aria-label=\"Money in and out\">\n *       a <thead> row of <th scope=\"col\">: Month, In, Out, Net (the last three className \"amount\")\n *       a <tbody> with one <tr> per month (key: month): <th scope=\"row\">, then three\n *       <td className=\"amount\"> with formatCents of inCents, outCents and netCents\n * The row header is formatMonth(month), followed by \" (so far)\" when `month` is the current\n * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).\n * No inline styles.\n */\nexport function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {\n  const now = new Date();\n  const currentYear = now.getFullYear();\n  const currentMonth = now.getMonth();\n\n  return (\n    <section aria-labelledby=\"cash-flow-heading\">\n      <h2 id=\"cash-flow-heading\">Money in and out</h2>\n      <p className=\"note\">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Money in and out\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Month</th>\n              <th scope=\"col\" className=\"amount\">In</th>\n              <th scope=\"col\" className=\"amount\">Out</th>\n              <th scope=\"col\" className=\"amount\">Net</th>\n            </tr>\n          </thead>\n          <tbody>\n            {cashFlow.map((item) => {\n              const [yearStr, monthStr] = item.month.split(\"-\");\n              const itemYear = parseInt(yearStr, 10);\n              const itemMonth = parseInt(monthStr, 10) - 1;\n              const isCurrentMonth = itemYear === currentYear && itemMonth === currentMonth;\n\n              return (\n                <tr key={item.month}>\n                  <th scope=\"row\">\n                    {formatMonth(item.month)}{isCurrentMonth ? \" (so far)\" : \"\"}\n                  </th>\n                  <td className=\"amount\">{formatCents(item.inCents)}</td>\n                  <td className=\"amount\">{formatCents(item.outCents)}</td>\n                  <td className=\"amount\">{formatCents(item.netCents)}</td>\n                </tr>\n              );\n            })}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}\n// FACTORY:END cash-flow-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. The write_function should only contain the function itself, not the markers.

### Tool write_function

```
{"marker":"cash-flow-section","code":"/**\n * Money in and out per month, one row per item of `cashFlow`, in the given order:\n * <section aria-labelledby=\"cash-flow-heading\">\n *   <h2 id=\"cash-flow-heading\">Money in and out</h2>\n *   <p className=\"note\">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>\n *   <div className=\"table-scroll\" tabIndex={0}>\n *     <table aria-label=\"Money in and out\">\n *       a <thead> row of <th scope=\"col\">: Month, In, Out, Net (the last three className \"amount\")\n *       a <tbody> with one <tr> per month (key: month): <th scope=\"row\">, then three\n *       <td className=\"amount\"> with formatCents of inCents, outCents and netCents\n * The row header is formatMonth(month), followed by \" (so far)\" when `month` is the current\n * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).\n * No inline styles.\n */\nexport function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {\n  const now = new Date();\n  const currentYear = now.getFullYear();\n  const currentMonth = now.getMonth();\n\n  return (\n    <section aria-labelledby=\"cash-flow-heading\">\n      <h2 id=\"cash-flow-heading\">Money in and out</h2>\n      <p className=\"note\">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Money in and out\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Month</th>\n              <th scope=\"col\" className=\"amount\">In</th>\n              <th scope=\"col\" className=\"amount\">Out</th>\n              <th scope=\"col\" className=\"amount\">Net</th>\n            </tr>\n          </thead>\n          <tbody>\n            {cashFlow.map((item) => {\n              const [yearStr, monthStr] = item.month.split(\"-\");\n              const itemYear = parseInt(yearStr, 10);\n              const itemMonth = parseInt(monthStr, 10) - 1;\n              const isCurrentMonth = itemYear === currentYear && itemMonth === currentMonth;\n\n              return (\n                <tr key={item.month}>\n                  <th scope=\"row\">\n                    {formatMonth(item.month)}{isCurrentMonth ? \" (so far)\" : \"\"}\n                  </th>\n                  <td className=\"amount\">{formatCents(item.inCents)}</td>\n                  <td className=\"amount\">{formatCents(item.outCents)}</td>\n                  <td className=\"amount\">{formatCents(item.netCents)}</td>\n                </tr>\n              );\n            })}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 57 lines between the cash-flow-section markers; all functions written
```

## Stopped: every marker written
