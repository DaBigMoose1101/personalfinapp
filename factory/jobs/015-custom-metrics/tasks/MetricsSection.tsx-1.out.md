# implement MetricsSection.tsx-1

target: packages/web/src/MetricsSection.tsx
markers: metric-summary, metric-value-text, metric-result-view, metric-card, metric-suggestion, metrics-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, constants, and helpers available.

### Tool read_file

```
{"path":"packages/web/src/MetricsSection.tsx"}
```

→

```
    1  // The user's own metrics: a definition the app computes, added here or suggested by the agent.
    2  import { cleanBankText } from "@finapp/shared/bank-text";
    3  import { CATEGORIES } from "@finapp/shared/categories";
    4  import { cleanMerchant } from "@finapp/shared/labels";
    5  import { formatCents } from "@finapp/shared/money";
    6  import { allowedGroupings, formatMetricValue, type MetricResult, type MetricValue } from "@finapp/shared/metrics";
    7  import type { OverviewMetric, OverviewMetricProposal, OverviewTransaction } from "@finapp/shared/overview";
    8  import type { Category, MetricSpec } from "@finapp/shared/schemas";
    9  import { useEffect, useId, useState, type FormEvent, type ReactElement } from "react";
   10  import type { Change } from "./changes.ts";
   11  import { categoryLabel, formatMonth } from "./format.ts";
   12  
   13  const BAD_NAME = "Enter a name of 1 to 60 characters, without long numbers.";
   14  const BAD_MONTHS = "Enter a whole number from 1 to 36.";
   15  
   16  type Saving = { saving: boolean; onChange: Change };
   17  type FormProps = Saving & { metrics: OverviewMetric[]; categories: Category[]; transactions: OverviewTransaction[] };
   18  type Props = FormProps & { proposals: OverviewMetricProposal[] };
   19  
   20  // FACTORY:BEGIN metric-summary
   21  /**
   22   * The whole definition in one sentence, without a final period, made of these parts in order:
   23   * 1. by operation: "Total <X>", "Average <X> per month", "Number of transactions with <X>",
   24   *    "<X> as a share of all money in" (or "out", from ratioTo; X starts with a capital: "Money out
   25   *    as a share of all money in"), "Change in <X>". X is "money in", "money out" or "net money" for
   26   *    of "in", "out", "net"; for operation "count" of "net" it is "money in or out".
   27   * 2. " in <categoryLabel(category)>" if category is given, then " at <merchant>" if given.
   28   * 3. ", by month", ", by category" or ", by merchant" (nothing for "none").
   29   * 4. ", over the newest <n> full months"; for months 1, ", over the newest full month". Without
   30   *    "full " when fullMonths is false ("newest 3 months", "newest month").
   31   * 5. only for "change": ", compared with the <n> months before"; for months 1, ", compared with
   32   *    the month before".
   33   * Example: "Total money out in Dining at Bistro, by month, over the newest 3 full months".
   34   */
   35  export function metricSummary(spec: MetricSpec): string {
   36    throw new Error("not implemented");
   37  }
   38  // FACTORY:END metric-summary
   39  
   40  // FACTORY:BEGIN metric-value-text
   41  /**
   42   * One result as text. value null: "Not available". For operation other than "change":
   43   * formatMetricValue(unit, value). For "change" (unit "cents"): "+$50.00 (+25.0%)" or
   44   * "-$50.00 (-20.0%)": the amount is formatCents(value) with "+" before it when value > 0; then, if
   45   * percent is not null, " (" + formatMetricValue("percent", percent) with "+" before it when
   46   * percent > 0 + ")". A value of 0 has no sign: "$0.00 (0.0%)".
   47   */
   48  function metricValueText(spec: MetricSpec, unit: MetricResult["unit"], result: MetricValue): string {
   49    throw new Error("not implemented");
   50  }
   51  // FACTORY:END metric-value-text
   52  
   53  // FACTORY:BEGIN metric-result-view
   54  /**
   55   * A result.
   56   * - result.months null: <p>Not enough data yet.</p> and nothing else.
   57   * - else first <p className="note"> with the months covered: formatMonth(from) + " to " +
   58   *   formatMonth(to), or just formatMonth(from) when from equals to. Then:
   59   *   - spec.groupBy "none": <p className="metric-value">{metricValueText(spec, result.unit, rows[0])}</p>
   60   *   - else, with no rows and no rest: <p>Nothing to show for this period.</p>
   61   *   - else <div className="table-scroll" tabIndex={0}><table aria-label={spec
```

## Turn 2 (tool_calls)

### Thinking

Good, I can see the file structure. Now let me check the test file to understand what's expected, and also look at the types and helper functions referenced.

### Tool read_file

```
{"path":"packages/web/src/metrics.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 015, AC9: the metric sections.
    3  import type { MetricResult } from "@finapp/shared/metrics";
    4  import type { OverviewMetric, OverviewMetricProposal, OverviewTransaction } from "@finapp/shared/overview";
    5  import type { MetricSpec } from "@finapp/shared/schemas";
    6  import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    7  import { afterEach, describe, expect, it, vi } from "vitest";
    8  import { metricSummary, MetricsSection } from "./MetricsSection.tsx";
    9  
   10  afterEach(cleanup);
   11  
   12  const HOSTILE = "<img src=x>";
   13  const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
   14    name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true, ...fields,
   15  });
   16  const result = (fields: Partial<MetricResult> = {}): MetricResult => ({
   17    unit: "cents", months: { from: "2026-01", to: "2026-03" }, previousMonths: null,
   18    rows: [{ name: null, value: 7500, percent: null }], rest: null, ...fields,
   19  });
   20  const metric = (fields: Partial<MetricSpec> = {}, data: Partial<MetricResult> = {}, id = "m1"): OverviewMetric => ({
   21    id, spec: spec(fields), result: result(data),
   22  });
   23  const txn = (merchant: string | null, id: string): OverviewTransaction => ({
   24    id, accountId: "a", date: "2026-01-01", amountCents: -1, description: "x", merchant, pending: false,
   25    pendingTransactionId: null, category: null,
   26  });
   27  
   28  type Props = Parameters<typeof MetricsSection>[0];
   29  function show(props: Partial<Props> = {}) {
   30    const onChange = vi.fn();
   31    const all: Props = { metrics: [], proposals: [], categories: ["Kids"], transactions: [], saving: false, onChange, ...props };
   32    const view = render(<MetricsSection {...all} />);
   33    return { onChange, ...view, update: (next: Partial<Props>) => view.rerender(<MetricsSection {...all} {...next} />) };
   34  }
   35  
   36  const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
   37  const maybe = (name: string) => screen.queryByLabelText(name);
   38  const set = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
   39  const options = (name: string) => [...(screen.getByLabelText(name) as HTMLSelectElement).options].map((o) => o.textContent);
   40  const add = () => fireEvent.click(screen.getByText("Add metric"));
   41  const rows = (name: string) =>
   42    within(screen.getByRole("table", { name })).getAllByRole("row").slice(1)
   43      .map((row) => [...row.children].map((cell) => cell.textContent));
   44  
   45  describe("metricSummary", () => {
   46    it.each([
   47      [spec(), "Total money out, over the newest 3 full months"],
   48      [spec({ operation: "average", of: "in" }), "Average money in per month, over the newest 3 full months"],
   49      [spec({ operation: "count" }), "Number of transactions with money out, over the newest 3 full months"],
   50      [spec({ operation: "count", of: "net" }), "Number of transactions with money in or out, over the newest 3 full months"],
   51      [spec({ operation: "ratio", ratioTo: "in" }), "Money out as a share of all money in, over the newest 3 full months"],
   52      [spec({ operation: "ratio", of: "net", ratioTo: "out" }), "Net money as a share of all money out, over the newest 3 full months"],
   53      [spec({ operation: "change" }), "Change in money out, over the newest 3 full months, compared with the 3 months before"],
   54      [spec({ operation: "change", months: 1 }), "Change in money out, over the newest full month, compared with the month before"],
   55      [spec({ category: "dining", merchant: "Bistro", groupBy: "month" }), "Total money out in Dining at Bistro, by month, over the newest 3 full months"],
   56      [spec({ groupBy: "category", fullMonths: false }), "Total money out, by 
```

### Tool read_file

```
{"path":"packages/shared/src/metrics.ts"}
```

→

```
    1  // Custom metrics: what a definition computes. Pure functions; only types from schemas.ts, so no zod.
    2  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    3  import { cleanMerchant } from "./labels.ts";
    4  import { formatCents } from "./money.ts";
    5  import type { DataSet } from "./reports.ts";
    6  import type { Account, Category, MetricSpec, Transaction } from "./schemas.ts";
    7  
    8  /** The most metric names that can be saved or waiting. */
    9  export const MAX_METRICS = 20;
   10  /** The most categories or merchants one metric lists; the others are combined into `rest`. */
   11  export const MAX_METRIC_GROUPS = 10;
   12  
   13  export type MetricValue = { value: number | null; percent: number | null };
   14  export type MetricRow = MetricValue & { name: string | null };
   15  export type MetricRest = (MetricValue & { groups: number }) | null;
   16  export type MetricResult = {
   17    unit: "cents" | "count" | "percent";
   18    /** YYYY-MM; null means not enough data. */
   19    months: { from: string; to: string } | null;
   20    /** Only for "change". */
   21    previousMonths: { from: string; to: string } | null;
   22    rows: MetricRow[];
   23    rest: MetricRest;
   24  };
   25  
   26  /** The months a metric covers, YYYY-MM, oldest first. `previous` is [] except for "change". */
   27  export type MetricPeriod = { months: string[]; previous: string[] };
   28  /** One matching transaction's non-zero contribution. */
   29  export type Contribution = { month: string; category: Category | null; merchant: string | null; cents: number };
   30  
   31  // FACTORY:BEGIN allowed-groupings
   32  /**
   33   * The groupings a metric may use, in this order:
   34   * "none" always; "month" unless operation is "average" or "change"; "category" only if `of` is
   35   * "out"; "merchant" only if `of` is "in" or "out". Returns a new array.
   36   */
   37  export function allowedGroupings(operation: MetricSpec["operation"], of: MetricSpec["of"]): MetricSpec["groupBy"][] {
   38    const result: MetricSpec["groupBy"][] = ["none"];
   39    if (operation !== "average" && operation !== "change") {
   40      result.push("month");
   41    }
   42    if (of === "out") {
   43      result.push("category");
   44    }
   45    if (of === "in" || of === "out") {
   46      result.push("merchant");
   47    }
   48    return result;
   49  }
   50  // FACTORY:END allowed-groupings
   51  
   52  // FACTORY:BEGIN format-metric-value
   53  /**
   54   * A value as text. "cents": formatCents(value). "count": value.toLocaleString("en-US").
   55   * "percent": value.toFixed(1) followed by "%".
   56   */
   57  export function formatMetricValue(unit: MetricResult["unit"], value: number): string {
   58    if (unit === "cents") return formatCents(value);
   59    if (unit === "count") return value.toLocaleString("en-US");
   60    return value.toFixed(1) + "%";
   61  }
   62  // FACTORY:END format-metric-value
   63  
   64  // FACTORY:BEGIN metric-period
   65  /**
   66   * The months a metric covers. Start from the months of
   67   * monthlyCashFlow(data.accounts, data.transactions, data.labels) over ALL the data, before any
   68   * filter (it returns newest first, with no gaps). If spec.fullMonths, drop the earliest and the
   69   * newest, which may be partial. For operations other than "change": months = the newest
   70   * spec.months of what is left, or all of them if fewer; previous = []. For "change": months needs
   71   * exactly spec.months and previous is the spec.months just before them; fewer than 2 * spec.months
   72   * left is not enough data. Returns null when there is not enough data or no month is left. Both
   73   * arrays are oldest first. Changes none of its inputs.
   74   */
   75  export function metricPeriod(data: DataSet, spec: MetricSpec): MetricPeriod | null {
   76    const allCashFlow = monthlyCashFlow(data.accounts, data.transactions, da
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

Now I have a good understanding of the codebase. Let me also check the ChartsSection.tsx to understand the patterns for saving, aria-disabled, and group table rendering.

### Tool read_file

```
{"path":"packages/web/src/ChartsSection.tsx"}
```

→

```
    1  // The user's saved charts, which the agent creates.
    2  import type { OverviewChart } from "@finapp/shared/overview";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { ReactElement } from "react";
    5  import type { Change } from "./changes.ts";
    6  import { Chart, SERIES_NAMES } from "./Chart.tsx";
    7  import { categoryLabel, formatMonth } from "./format.ts";
    8  
    9  type Props = { charts: OverviewChart[]; saving: boolean; onChange: Change };
   10  
   11  /**
   12   * The line under a chart's title: these parts joined with ", ", leaving out the ones that don't
   13   * apply:
   14   * - data.months: "<formatMonth(from)> to <formatMonth(to)>", or just "<formatMonth(from)>" when
   15   *   from equals to; nothing when data.months is null;
   16   * - spec.category: "Category: <categoryLabel(category)>";
   17   * - spec.merchant: "Merchant: <merchant>".
   18   */
   19  export function chartNote({ spec, data }: OverviewChart): string {
   20    const parts: string[] = [];
   21  
   22    if (data.months !== null) {
   23      const { from, to } = data.months;
   24      parts.push(from === to ? formatMonth(from) : `${formatMonth(from)} to ${formatMonth(to)}`);
   25    }
   26  
   27    if (spec.category !== undefined && spec.category !== null) {
   28      parts.push(`Category: ${categoryLabel(spec.category)}`);
   29    }
   30  
   31    if (spec.merchant !== undefined && spec.merchant !== null) {
   32      parts.push(`Merchant: ${spec.merchant}`);
   33    }
   34  
   35    return parts.join(", ");
   36  }
   37  
   38  /**
   39   * A month chart's numbers:
   40   * <details><summary>Show the numbers</summary>
   41   *   <div className="table-scroll" tabIndex={0}>
   42   *     <table aria-label={`Numbers for ${spec.title}`}>
   43   *       <thead>: <th scope="col">Month</th>, then <th scope="col" className="amount"> with
   44   *       SERIES_NAMES[value] for each of spec.show
   45   *       <tbody>: one row per data.points, in order: <th scope="row">{formatMonth(point.name ?? "")}
   46   *       </th>, then <td className="amount">{formatCents(cents)}</td> per value.
   47   */
   48  export function ChartNumbers({ spec, data }: OverviewChart): ReactElement {
   49    return (
   50      <details>
   51        <summary>Show the numbers</summary>
   52        <div className="table-scroll" tabIndex={0}>
   53          <table aria-label={`Numbers for ${spec.title}`}>
   54            <thead>
   55              <tr>
   56                <th scope="col">Month</th>
   57                {spec.show.map((value) => (
   58                  <th key={value} scope="col" className="amount">
   59                    {SERIES_NAMES[value]}
   60                  </th>
   61                ))}
   62              </tr>
   63            </thead>
   64            <tbody>
   65              {data.points.map((point) => (
   66                <tr key={point.name ?? ""}>
   67                  <th scope="row">{formatMonth(point.name ?? "")}</th>
   68                  {spec.show.map((value, idx) => (
   69                    <td key={value} className="amount">
   70                      {formatCents(point.cents[idx] ?? 0)}
   71                    </td>
   72                  ))}
   73                </tr>
   74              ))}
   75            </tbody>
   76          </table>
   77        </div>
   78      </details>
   79    );
   80  }
   81  
   82  /**
   83   * A category or merchant chart:
   84   * <div className="table-scroll" tabIndex={0}><table aria-label={spec.title}>
   85   *   <thead> <th scope="col">Category</th> or Merchant (by spec.groupBy),
   86   *     <th scope="col">Size</th>, <th scope="col" className="amount">Amount</th>
   87   *   <tbody> one row per data.points, then one for data.rest if it isn't null:
   88   *     <th scope="row"> the name: categoryLabel(name) for categories; for merchants the name,
   89   *       or "No merchant" for null; 
```

## Turn 4 (tool_calls)

### Thinking

Now I have a clear picture. Let me also check the OverviewMetric type to understand the structure:

### Tool read_file

```
{"path":"packages/shared/src/overview.ts"}
```

→

```
    1  // What GET /api/overview replies with. Types only.
    2  import type { MonthlyCashFlow } from "./cash-flow.ts";
    3  import type { ChartData } from "./charts.ts";
    4  import type { CostCuts } from "./cost-cuts.ts";
    5  import type { DebtPayoff } from "./debt-payoff.ts";
    6  import type { MetricResult } from "./metrics.ts";
    7  import type { CashForecast } from "./forecast.ts";
    8  import type { MonthlySpending } from "./reports.ts";
    9  import type { SpendingLimitResult } from "./spending-limit.ts";
   10  import type { Account, Category, ChartSpec, MetricSpec, Transaction } from "./schemas.ts";
   11  
   12  export type OverviewTransaction = Transaction & { category: Category | null };
   13  
   14  /** An approved rule, with how many transactions have its merchant. */
   15  export type OverviewRule = { merchant: string; category: Category; matching: number };
   16  
   17  /** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
   18  export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };
   19  
   20  /** An approved monthly budget; `spentCents` is for the newest month with data. */
   21  export type OverviewBudget = { category: Category; limitCents: number; spentCents: number };
   22  /** An approved savings goal. */
   23  export type OverviewGoal = { name: string; targetCents: number; targetDate: string | null };
   24  /** A suggested budget; `currentLimitCents` is the limit approval would replace, or null. */
   25  export type OverviewBudgetProposal = OverviewBudget & { id: string; currentLimitCents: number | null };
   26  /** A suggested goal; `current` is the goal approval would replace, or null. */
   27  export type OverviewGoalProposal = OverviewGoal & {
   28    id: string;
   29    current: { targetCents: number; targetDate: string | null } | null;
   30  };
   31  
   32  /** A saved chart with its numbers. */
   33  export type OverviewChart = { id: string; spec: ChartSpec; data: ChartData };
   34  
   35  /** A saved metric with its result. */
   36  export type OverviewMetric = { id: string; spec: MetricSpec; result: MetricResult };
   37  /** A suggested metric; `replaces` says a saved metric has its name. */
   38  export type OverviewMetricProposal = OverviewMetric & { replaces: boolean };
   39  
   40  export interface Overview {
   41    /** Goes up with every change the app makes; see GET /api/revision. */
   42    revision: number;
   43    /** Which data set this is. */
   44    dataSet: "sample" | "sandbox";
   45    accounts: Account[];
   46    transactions: OverviewTransaction[];
   47    cashFlow: MonthlyCashFlow[];
   48    /** The user's own categories, in the order they were created. */
   49    categories: Category[];
   50    spending: MonthlySpending[];
   51    /** Sorted by merchant (plain <). */
   52    rules: OverviewRule[];
   53    /** Sorted by merchant (plain <). */
   54    ruleProposals: OverviewRuleProposal[];
   55    /** Sorted by title, then id (plain <). */
   56    charts: OverviewChart[];
   57    /** Sorted by category (plain <). */
   58    budgets: OverviewBudget[];
   59    /** Sorted by name (plain <). */
   60    goals: OverviewGoal[];
   61    /** Sorted by category (plain <). */
   62    budgetProposals: OverviewBudgetProposal[];
   63    /** Sorted by name (plain <). */
   64    goalProposals: OverviewGoalProposal[];
   65    /** Sorted by name, then id (plain <). */
   66    metrics: OverviewMetric[];
   67    /** Sorted by name, then id (plain <). */
   68    metricProposals: OverviewMetricProposal[];
   69    /** Recurring items and the forecast, from the effective labels. */
   70    forecast: CashForecast;
   71    /** What is left to spend until the end of the month, from the same data as `forecast`. */
   72    spendingLimit: SpendingLimitResult;
   73    /** Where costs could be cut, from the same data as `spendingLimit`. */
   74    costCuts: Cos
```

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts"}
```

→

```
    1  // The shapes of the data files. Kept out of index.ts so the web bundle doesn't need zod.
    2  //
    3  // Signs: an outflow is negative and an inflow positive, on every account. A card purchase is
    4  // negative on the card; a card payment is negative on checking and positive on the card.
    5  // balanceCents follows the same rule, so money owed is negative, and posted transactions add
    6  // up to the change in balance.
    7  import { z } from "zod";
    8  import { cleanBankText } from "./bank-text.ts";
    9  import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "./categories.ts";
   10  import { allowedGroupings } from "./metrics.ts";
   11  import { MAX_PLAN_CENTS } from "./money.ts";
   12  
   13  export { CATEGORIES };
   14  
   15  /** The name of a category the user created, exactly as stored. */
   16  const customCategorySchema = z.string().refine((value) => normalizeCategoryName(value) === value);
   17  
   18  /**
   19   * A built-in category or the name of one of the user's own. Whether such a category exists is
   20   * checked where it is written, against categories.json.
   21   */
   22  export const categorySchema = z
   23    .string()
   24    .refine((value) => (CATEGORIES as readonly string[]).includes(value) || normalizeCategoryName(value) === value);
   25  export type Category = z.infer<typeof categorySchema>;
   26  
   27  /** categories.json: the user's own categories, in the order they were created. */
   28  export const categoriesSchema = z
   29    .array(customCategorySchema)
   30    .max(MAX_CUSTOM_CATEGORIES)
   31    .refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length);
   32  
   33  const id = z.string().min(1);
   34  /** A safe integer number of cents. */
   35  const cents = z.int();
   36  /** A real calendar date, YYYY-MM-DD. */
   37  const date = z.iso.date();
   38  
   39  export const accountSchema = z.strictObject({
   40    id,
   41    name: z.string().min(1),
   42    institution: z.string().min(1),
   43    type: z.enum(["checking", "savings", "credit", "loan"]),
   44    balanceCents: cents,
   45    creditLimitCents: cents.min(0).nullable(),
   46  });
   47  export type Account = z.infer<typeof accountSchema>;
   48  
   49  export const liabilitySchema = z.strictObject({
   50    accountId: id,
   51    /** 22.99 means 22.99%. */
   52    aprPercent: z.number().min(0).nullable(),
   53    minimumPaymentCents: cents.min(0).nullable(),
   54    nextPaymentDueDate: date.nullable(),
   55  });
   56  export type Liability = z.infer<typeof liabilitySchema>;
   57  
   58  export const transactionSchema = z.strictObject({
   59    id,
   60    accountId: id,
   61    date,
   62    amountCents: cents,
   63    /** Raw bank text. */
   64    description: z.string(),
   65    merchant: z.string().min(1).nullable(),
   66    pending: z.boolean(),
   67    /** The pending record this one replaced. */
   68    pendingTransactionId: id.nullable(),
   69  });
   70  export type Transaction = z.infer<typeof transactionSchema>;
   71  
   72  export const labelSchema = z.strictObject({
   73    category: categorySchema,
   74    setBy: z.enum(["user", "agent"]),
   75  });
   76  export type Label = z.infer<typeof labelSchema>;
   77  
   78  export const accountsSchema = z
   79    .array(accountSchema)
   80    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   81  
   82  export const liabilitiesSchema = z
   83    .array(liabilitySchema)
   84    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   85  
   86  /** Transaction id to label. */
   87  export const labelsSchema = z.record(id, labelSchema);
   88  
   89  /** Merchant to category. */
   90  export const rulesSchema = z.record(z.string().min(1), categorySchema);
   91  
   92  /** An agent's suggested merchant rule, waiting in proposals/<uuid>.json for the user. */
  
```

## Turn 5 (length)

### Thinking

Now I have all the context I need. Let me implement all 6 functions. Let me start with the simpler ones and work up to the more complex ones.

1. **metricSummary** - Builds a description string from the MetricSpec
2. **metricValueText** - Formats a single result value as text
3. **MetricResultView** - React component for displaying a metric result
4. **MetricCard** - React component for a saved metric
5. **MetricSuggestion** - React component for a metric proposal
6. **MetricsSection** - Main section component

Let me implement them one by one:

### metricSummary
The spec gives clear instructions:
1. By operation: 
   - "sum" of "in" → "Total money in"
   - "sum" of "out" → "Total money out"  
   - "sum" of "net" → "Total net money"
   - "average" → "Average <X> per month"
   - "count" of "in" → "Number of transactions with money in"
   - "count" of "out" → "Number of transactions with money out"
   - "count" of "net" → "Number of transactions with money in or out"
   - "ratio" with ratioTo "in" → "Money out as a share of all money in" (X starts with capital)
   - "ratio" with ratioTo "out" → "Money out as a share of all money out" (if of is "out")
   - "ratio" with of "net" and ratioTo "out" → "Net money as a share of all money out"
   - "change" → "Change in <X>"
   
   For ratio: X is the "of" value (capitalized), and ratioTo is the denominator.

2. " in <categoryLabel(category)>" if category is given
3. " at <merchant>" if merchant is given
4. ", by month", ", by category" or ", by merchant" (nothing for "none")
5. ", over the newest <n> full months" (or "full" when fullMonths is false)
6. For "change": ", compared with the <n> months before"

Looking at the test cases, I can see the exact format needed. For the ratio operation, the pattern is `<X> as a share of all money <ratioTo>` where X is the capitalized `of` value. For change operations, I need to handle the month comparison phrasing based on the number of months.

Now I'll implement the metricSummary function to handle all these cases:

```typescript
export function metricSummary(spec: MetricSpec): string {
  // 1. Build the operation part
  let operationPart: string;
  const x = spec.of === "in" ? "money in" : spec.of === "out" ? "money out" : "net money";
  
  switch (spec.operation) {
    case "sum":
      operationPart = `Total ${x}`;
      break;
    case "average":
      operationPart = `Average ${x} per month`;
      break;
    case "count":
      operationPart = spec.of === "net" 
        ? "Number of transactions with money in or out"
        : `Number of transactions with ${x}`;
      break;
    case "ratio":
      const ratioX = spec.of === "in" ? "Money in" : spec.of === "out" ? "Money out" : "Net money";
      operationPart = `${ratioX} as a share of all money ${spec.ratioTo}`;
      break;
    case "change":
      operationPart = `Change in ${x}`;
      break;
  }
  
  // 2. Add category if present
  if (spec.category !== undefined) {
    operationPart += ` in ${categoryLabel(spec.category)}`;
  }
  
  // 3. Add merchant if present
  if (spec.merchant !== undefined) {
    operationPart += ` at ${spec.merchant}`;
  }
  
  // 4. Add grouping
  if (spec.groupBy !== "none") {
    operationPart += `, by ${spec.groupBy}`;
  }
  
  // 5. Add months
  const monthsText = spec.fullMonths 
    ? ` over the newest ${spec.months} full month${spec.months > 1 ? "s" : ""}`
    : `

## ERROR

no write_function call and no code block; missing: metric-summary, metric-value-text, metric-result-view, metric-card, metric-suggestion, metrics-section
