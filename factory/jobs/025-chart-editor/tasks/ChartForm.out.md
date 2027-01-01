# implement ChartForm

target: packages/web/src/ChartForm.tsx
markers: chart-preview, chart-fields, chart-form

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the necessary imports to understand the existing code structure.

### Tool read_file

```
{"path":"packages/web/src/ChartForm.tsx"}
```

→

```
    1  // The form that adds or edits a chart, with a live preview computed in the browser. Titles and
    2  // merchants are only ever React children or attribute values, never HTML.
    3  import { CATEGORIES } from "@finapp/shared/categories";
    4  import { allowedChartTypes, allowedShows, chartData, chartDataSet, sameChartSpec, showKey } from "@finapp/shared/charts";
    5  import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
    6  import type { Account, Category, ChartSpec } from "@finapp/shared/schemas";
    7  import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactElement, type RefObject } from "react";
    8  import type { Change } from "./changes.ts";
    9  import {
   10    chartProblems,
   11    merchantOptions,
   12    readDraft,
   13    withGroupBy,
   14    type ChartDraft,
   15    type ChartProblems,
   16  } from "./chart-form.ts";
   17  import { SHOW_NAMES } from "./Chart.tsx";
   18  import { ChartBody, chartNote } from "./ChartsSection.tsx";
   19  import { categoryLabel } from "./format.ts";
   20  
   21  /** Categories a chart can't be filtered by: moves between the user's own accounts. */
   22  const NOT_CHARTED: readonly string[] = ["transfer", "card_payment", "loan_payment"];
   23  
   24  // FACTORY:BEGIN chart-preview
   25  /**
   26   * <div role="group" aria-label="Preview" className="chart-preview">, holding in order:
   27   * - <strong>: draft.title trimmed, or "Untitled chart" when that is empty;
   28   * - with spec = readDraft(draft).spec: when null,
   29   *   <p>Enter a number of months from 1 to 36 to see the preview.</p> and nothing more;
   30   * - otherwise data = chartData(chartDataSet(accounts, transactions), spec), computed in a
   31   *   useMemo, and `named` = { ...spec, title: "Preview" }: <p className="note">{chartNote({ id:
   32   *   "preview", spec: named, data })}</p> (left out when the note is ""), then
   33   *   <ChartBody spec={named} data={data} />.
   34   * Call the useMemo unconditionally (readDraft returns a new spec on every render, so depend on
   35   * draft, accounts and transactions). Makes no request.
   36   */
   37  export function ChartPreview({
   38    draft,
   39    accounts,
   40    transactions,
   41  }: {
   42    draft: ChartDraft;
   43    accounts: Account[];
   44    transactions: OverviewTransaction[];
   45  }): ReactElement {
   46    throw new Error("not implemented");
   47  }
   48  // FACTORY:END chart-preview
   49  
   50  // FACTORY:BEGIN chart-fields
   51  /**
   52   * The form's controls and error lines, as a fragment. Each control is inside its <label>, the
   53   * label's text first, in this order (all controlled by `draft`; every change calls
   54   * onDraft(newDraft) with a new object):
   55   * 1. "Title": <input type="text" ref={titleRef}>.
   56   * 2. "Group by": <select> with month "Month", category "Category", merchant "Merchant"; a change
   57   *    calls onDraft(withGroupBy(draft, value)).
   58   * 3. "Type": <select> with one option per allowedChartTypes(draft.groupBy): bar "Bar", line
   59   *    "Line".
   60   * 4. "Show": <select value={showKey(draft.show)}> with one option per
   61   *    allowedShows(draft.groupBy): value showKey(show), text SHOW_NAMES[that key]. A change sets
   62   *    `show` to the allowedShows entry with that key.
   63   * 5. "Months": <input type="text" inputMode="numeric">.
   64   * 6. "Category": <select>: value "" "All", then CATEGORIES without NOT_CHARTED, then
   65   *    `categories` (the user's own), each option's text categoryLabel(name).
   66   * 7. "Merchant": <select>: value "" "All", then each of `merchants`; when draft.merchant is not ""
   67   *    and not in `merchants`, one more option with value draft.merchant and the text
   68   *    `${draft.merchant} (no transactions)` (one string).
   69   * After the controls, for each key set in `problems`, <p role="alert">{message}</p>. Those
```

### Tool read_file

```
{"path":"packages/web/src/chart-form.ts"}
```

→

```
    1  // The chart form's values and the checks on them. Pure: no React and no zod.
    2  import { cleanBankText } from "@finapp/shared/bank-text";
    3  import { allowedChartTypes, allowedShows, sameChartSpec, showKey } from "@finapp/shared/charts";
    4  import { cleanMerchant } from "@finapp/shared/labels";
    5  import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
    6  import type { ChartSpec } from "@finapp/shared/schemas";
    7  
    8  /** What the form holds. In category, merchant and months it is text; "" means no filter. */
    9  export type ChartDraft = {
   10    title: string;
   11    type: ChartSpec["type"];
   12    show: ChartSpec["show"];
   13    groupBy: ChartSpec["groupBy"];
   14    category: string;
   15    merchant: string;
   16    months: string;
   17  };
   18  
   19  /** What "Add a chart" starts with. */
   20  export const NEW_CHART: ChartDraft = {
   21    title: "",
   22    type: "bar",
   23    show: ["out"],
   24    groupBy: "month",
   25    category: "",
   26    merchant: "",
   27    months: "12",
   28  };
   29  
   30  export const BAD_TITLE = "Enter a title of 1 to 80 characters, without long numbers.";
   31  export const BAD_MONTHS = "Enter a whole number from 1 to 36.";
   32  export const BAD_MERCHANT = "Choose a merchant that has transactions, or All.";
   33  export const DUPLICATE_CHART = "You already have this exact chart.";
   34  
   35  /** What stops the form from being sent; a missing key means no problem of that kind. */
   36  export type ChartProblems = { title?: string; months?: string; merchant?: string; duplicate?: string };
   37  
   38  // FACTORY:BEGIN draft-of
   39  /**
   40   * A saved spec as the form's values: title, type, show and groupBy as they are (the order of
   41   * `show` is kept), category and merchant "" when the spec has none, months as String(months).
   42   */
   43  export function draftOf(spec: ChartSpec): ChartDraft {
   44    return {
   45      title: spec.title,
   46      type: spec.type,
   47      show: spec.show,
   48      groupBy: spec.groupBy,
   49      category: spec.category ?? "",
   50      merchant: spec.merchant ?? "",
   51      months: String(spec.months),
   52    };
   53  }
   54  // FACTORY:END draft-of
   55  
   56  // FACTORY:BEGIN with-group-by
   57  /**
   58   * A new draft with this groupBy. `type` is kept if it is in allowedChartTypes(groupBy), else
   59   * "bar". `show` is kept (the same values in the same order) if showKey(draft.show) is the showKey
   60   * of one of allowedShows(groupBy), else ["out"]. The other fields are kept. Does not change
   61   * `draft`.
   62   */
   63  export function withGroupBy(draft: ChartDraft, groupBy: ChartSpec["groupBy"]): ChartDraft {
   64    const allowedTypes = allowedChartTypes(groupBy);
   65    const type = allowedTypes.includes(draft.type) ? draft.type : "bar";
   66  
   67    const allowed = allowedShows(groupBy);
   68    const currentKey = showKey(draft.show);
   69    const show = allowed.some((s) => showKey(s) === currentKey) ? draft.show : ["out"];
   70  
   71    return {
   72      ...draft,
   73      type,
   74      show,
   75      groupBy,
   76    };
   77  }
   78  // FACTORY:END with-group-by
   79  
   80  // FACTORY:BEGIN read-draft
   81  /**
   82   * Checks the typed fields. title and months are trimmed first.
   83   * - titleBad: the trimmed title is empty, longer than 80 (.length), or cleanBankText(title) is
   84   *   not the title.
   85   * - monthsBad: the trimmed months is not digits only (/^\d+$/), or its number is not 1 to 36.
   86   * - spec: null when monthsBad. Otherwise { title (trimmed, even when titleBad, for the preview),
   87   *   type, show, groupBy, months (a number) }, plus `category` and `merchant` only when not ""
   88   *   (leave the keys out otherwise; do not set them to undefined).
   89   * Throws nothing.
   90   */
   91  export function readDraft(draft: Ch
```

### Tool read_file

```
{"path":"packages/shared/src/charts.ts"}
```

→

```
    1  // The numbers behind a chart. Pure functions; only types from schemas.ts, so no zod.
    2  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    3  import { cleanMerchant } from "./labels.ts";
    4  import type { OverviewTransaction } from "./overview.ts";
    5  import type { DataSet } from "./reports.ts";
    6  import type { Account, ChartSpec, Transaction } from "./schemas.ts";
    7  
    8  /** The most charts that can be saved. */
    9  export const MAX_CHARTS = 20;
   10  /** The most categories or merchants one chart lists; the others are summed into `rest`. */
   11  export const MAX_CHART_GROUPS = 10;
   12  
   13  export type ChartPoint = { name: string | null; cents: number[] };
   14  export type ChartData = {
   15    /** The months covered, YYYY-MM; null when there are no transactions. */
   16    months: { from: string; to: string } | null;
   17    points: ChartPoint[];
   18    /** The groups left out of `points`, or null. */
   19    rest: { groups: number; cents: number } | null;
   20  };
   21  
   22  /**
   23   * The transactions a chart counts, in data.transactions order: those whose month
   24   * (date.slice(0, 7)) is from `from` to `to`, both included (plain string comparison), and,
   25   * when spec.category is given, whose label (data.labels[id].category, looked up only with
   26   * Object.hasOwn) equals it, and, when spec.merchant is given, whose
   27   * cleanMerchant(merchant) equals it exactly. Changes none of its inputs.
   28   */
   29  export function chartTransactions(data: DataSet, spec: ChartSpec, from: string, to: string): Transaction[] {
   30    return data.transactions.filter((tx) => {
   31      const month = tx.date.slice(0, 7);
   32      if (month < from || month > to) return false;
   33  
   34      if (spec.category !== undefined) {
   35        const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
   36        if (label?.category !== spec.category) return false;
   37      }
   38  
   39      if (spec.merchant !== undefined) {
   40        if (cleanMerchant(tx.merchant) !== spec.merchant) return false;
   41      }
   42  
   43      return true;
   44    });
   45  }
   46  
   47  /**
   48   * One value per entry of `show`, in its order: "in" is inCents, "out" is outCents, "net" is
   49   * inCents - outCents. No value is ever -0.
   50   */
   51  export function shownCents(show: ChartSpec["show"], inCents: number, outCents: number): number[] {
   52    return show.map((s) => {
   53      let value: number;
   54      if (s === "in") {
   55        value = inCents;
   56      } else if (s === "out") {
   57        value = outCents;
   58      } else {
   59        value = inCents - outCents;
   60      }
   61      return value === 0 ? 0 : value;
   62    });
   63  }
   64  
   65  /**
   66   * One point per entry of `months` (YYYY-MM strings, already oldest first), in that order:
   67   * { name: the month, cents: shownCents(spec.show, inSum, outSum) }, where the sums are
   68   * flowOf(type of the transaction's account or undefined, amountCents, label category or null)
   69   * over the `used` transactions of that month. A month without any has zeros. Labels are
   70   * data.labels[id], looked up only with Object.hasOwn. No -0. Changes none of its inputs.
   71   */
   72  export function monthPoints(data: DataSet, spec: ChartSpec, months: string[], used: Transaction[]): ChartPoint[] {
   73    const accountTypes = new Map<string, Account["type"]>();
   74    for (const acc of data.accounts) accountTypes.set(acc.id, acc.type);
   75  
   76    return months.map((month) => {
   77      let inSum = 0;
   78      let outSum = 0;
   79  
   80      for (const tx of used) {
   81        if (tx.date.slice(0, 7) !== month) continue;
   82  
   83        const accountType = accountTypes.get(tx.accountId);
   84        const label = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id] : undefined;
   85        
```

## Turn 2 (tool_calls)

### Thinking

Let me read the test file to understand the expected behavior better, and also check the ChartsSection.tsx for ChartBody and chartNote.

### Tool read_file

```
{"path":"packages/web/src/ChartsSection.tsx"}
```

→

```
    1  // The user's saved charts, which the user or the agent creates.
    2  import { MAX_CHARTS, type ChartData } from "@finapp/shared/charts";
    3  import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
    4  import { formatCents } from "@finapp/shared/money";
    5  import type { Account, Category, ChartSpec } from "@finapp/shared/schemas";
    6  import { useEffect, useRef, useState, type ReactElement } from "react";
    7  import type { Change } from "./changes.ts";
    8  import { Chart, SERIES_NAMES } from "./Chart.tsx";
    9  import { draftOf, NEW_CHART } from "./chart-form.ts";
   10  import { ChartForm } from "./ChartForm.tsx";
   11  import { categoryLabel, formatMonth } from "./format.ts";
   12  
   13  type Props = {
   14    charts: OverviewChart[];
   15    accounts: Account[];
   16    transactions: OverviewTransaction[];
   17    categories: Category[];
   18    saving: boolean;
   19    onChange: Change;
   20  };
   21  
   22  /**
   23   * The line under a chart's title: these parts joined with ", ", leaving out the ones that don't
   24   * apply:
   25   * - data.months: "<formatMonth(from)> to <formatMonth(to)>", or just "<formatMonth(from)>" when
   26   *   from equals to; nothing when data.months is null;
   27   * - spec.category: "Category: <categoryLabel(category)>";
   28   * - spec.merchant: "Merchant: <merchant>".
   29   */
   30  export function chartNote({ spec, data }: OverviewChart): string {
   31    const parts: string[] = [];
   32  
   33    if (data.months !== null) {
   34      const { from, to } = data.months;
   35      parts.push(from === to ? formatMonth(from) : `${formatMonth(from)} to ${formatMonth(to)}`);
   36    }
   37  
   38    if (spec.category !== undefined && spec.category !== null) {
   39      parts.push(`Category: ${categoryLabel(spec.category)}`);
   40    }
   41  
   42    if (spec.merchant !== undefined && spec.merchant !== null) {
   43      parts.push(`Merchant: ${spec.merchant}`);
   44    }
   45  
   46    return parts.join(", ");
   47  }
   48  
   49  /**
   50   * A month chart's numbers:
   51   * <details><summary>Show the numbers</summary>
   52   *   <div className="table-scroll" tabIndex={0}>
   53   *     <table aria-label={`Numbers for ${spec.title}`}>
   54   *       <thead>: <th scope="col">Month</th>, then <th scope="col" className="amount"> with
   55   *       SERIES_NAMES[value] for each of spec.show
   56   *       <tbody>: one row per data.points, in order: <th scope="row">{formatMonth(point.name ?? "")}
   57   *       </th>, then <td className="amount">{formatCents(cents)}</td> per value.
   58   */
   59  export function ChartNumbers({ spec, data }: OverviewChart): ReactElement {
   60    return (
   61      <details>
   62        <summary>Show the numbers</summary>
   63        <div className="table-scroll" tabIndex={0}>
   64          <table aria-label={`Numbers for ${spec.title}`}>
   65            <thead>
   66              <tr>
   67                <th scope="col">Month</th>
   68                {spec.show.map((value) => (
   69                  <th key={value} scope="col" className="amount">
   70                    {SERIES_NAMES[value]}
   71                  </th>
   72                ))}
   73              </tr>
   74            </thead>
   75            <tbody>
   76              {data.points.map((point) => (
   77                <tr key={point.name ?? ""}>
   78                  <th scope="row">{formatMonth(point.name ?? "")}</th>
   79                  {spec.show.map((value, idx) => (
   80                    <td key={value} className="amount">
   81                      {formatCents(point.cents[idx] ?? 0)}
   82                    </td>
   83                  ))}
   84                </tr>
   85              ))}
   86            </tbody>
   87          </table>
   88        </div>
   89      </details>
   90    );
   91  }
   92  
   93  /**
   94   * A category or merchant chart:
   95  
```

### Tool read_file

```
{"path":"packages/web/src/chart-editor.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // 025 AC6 to AC11 and AC13: the chart form, its preview, and removing a chart.
    3  import type { ChartData } from "@finapp/shared/charts";
    4  import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
    5  import type { Account, ChartSpec } from "@finapp/shared/schemas";
    6  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    7  import { createRef } from "react";
    8  import { afterEach, describe, expect, it, vi } from "vitest";
    9  import { BAD_MERCHANT, BAD_MONTHS, BAD_TITLE, DUPLICATE_CHART, NEW_CHART, type ChartDraft } from "./chart-form.ts";
   10  import { ChartFields, ChartForm, ChartPreview, type ChartFormProps } from "./ChartForm.tsx";
   11  import { ChartBody, ChartFigure, ChartRemove, ChartsSection } from "./ChartsSection.tsx";
   12  
   13  afterEach(cleanup);
   14  
   15  const HOSTILE = "<img src=x>";
   16  const accounts: Account[] = [
   17    { id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 0, creditLimitCents: null },
   18  ];
   19  const tx = (id: string, date: string, amountCents: number, merchant: string, category: string | null): OverviewTransaction => ({
   20    id, accountId: "a1", date, amountCents, description: merchant, merchant, pending: false, pendingTransactionId: null, category, receipt: null,
   21  });
   22  const transactions = [
   23    tx("t1", "2026-01-05", -1500, "Cafe", "dining"),
   24    tx("t2", "2026-01-09", 90000, "Employer", "income"),
   25    tx("t3", "2026-02-05", -2500, "Cafe", "dining"),
   26    tx("t4", "2026-02-07", -700, "Grocer", "groceries"),
   27  ];
   28  const data: ChartData = { months: { from: "2026-01", to: "2026-02" }, points: [{ name: "2026-01", cents: [100] }, { name: "2026-02", cents: [200] }], rest: null };
   29  const spec = (over: Partial<ChartSpec> = {}): ChartSpec => ({ title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12, ...over });
   30  const chart = (over: Partial<ChartSpec> = {}, id = "c1"): OverviewChart => ({ id, spec: spec(over), data });
   31  const twenty = Array.from({ length: 20 }, (_, i) => chart({ title: `C${String(i).padStart(2, "0")}` }, `c${i}`));
   32  
   33  const field = <T extends HTMLElement = HTMLInputElement>(label: string) => screen.getByLabelText(label) as T;
   34  const set = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
   35  const options = (label: string) => [...field<HTMLSelectElement>(label).options].map((o) => o.textContent);
   36  const button = (name: string) => screen.getByRole("button", { name });
   37  const click = (name: string) => fireEvent.click(button(name));
   38  const preview = () => screen.getByRole("group", { name: "Preview" });
   39  const alerts = () => screen.queryAllByRole("alert").map((a) => a.textContent);
   40  const focused = () => document.activeElement;
   41  
   42  function form(over: Partial<ChartFormProps> = {}) {
   43    const props: ChartFormProps = {
   44      start: NEW_CHART, charts: [], accounts, transactions, categories: ["Kids"], saving: false,
   45      onChange: vi.fn(), onClose: vi.fn(), ...over,
   46    };
   47    const view = render(<ChartForm {...props} />);
   48    return {
   49      props,
   50      view,
   51      onChange: props.onChange as ReturnType<typeof vi.fn>,
   52      onClose: props.onClose as ReturnType<typeof vi.fn>,
   53      update: (next: Partial<ChartFormProps>) => view.rerender(<ChartForm {...props} {...next} />),
   54    };
   55  }
   56  
   57  const sectionProps = { accounts, transactions, categories: ["Kids"] };
   58  function section(charts: OverviewChart[], saving = false) {
   59    const onChange = vi.fn();
   60    const element = (list: OverviewChart[], busy = saving) => (
   61      <ChartsSection {...sectionProps} charts={list} saving={busy} onChange={onChange} />
   62    );
   63    cons
```

## Turn 3 (tool_calls)

### Thinking

Let me read the rest of the test file and the Chart.tsx for SHOW_NAMES:

### Tool read_file

```
{"path":"packages/web/src/Chart.tsx"}
```

→

```
    1  // A bar or line chart by month, as plain SVG. No inline styles: the CSP blocks them.
    2  import type { ChartPoint } from "@finapp/shared/charts";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { ChartSpec } from "@finapp/shared/schemas";
    5  import type { ReactElement } from "react";
    6  
    7  /** The drawing's size in SVG units, and the plot area inside it. Value labels go left of it. */
    8  export const WIDTH = 640;
    9  export const HEIGHT = 260;
   10  /** The margins hold value labels up to "-$100,000,000.00" and ones moved off the zero line. */
   11  export const PLOT = { left: 130, top: 24, width: 500, height: 200 };
   12  /** The least distance between the baselines of two value labels. */
   13  export const LABEL_GAP = 14;
   14  /** Legend and table names for each value. */
   15  export const SERIES_NAMES = { in: "Money in", out: "Money out", net: "Net" } as const;
   16  /** The name of each choice of values, by its showKey. */
   17  export const SHOW_NAMES: Record<string, string> = {
   18    in: "Money in",
   19    out: "Money out",
   20    net: "Net",
   21    "in,out": "Money in and out",
   22    "in,net": "Money in and net",
   23    "out,net": "Money out and net",
   24    "in,out,net": "Money in, out and net",
   25  };
   26  
   27  export type ChartScale = { min: number; max: number; y: (cents: number) => number };
   28  
   29  type SeriesProps = { show: ChartSpec["show"]; points: ChartPoint[]; scale: ChartScale };
   30  
   31  /**
   32   * The vertical scale for `values` in a plot `height` units tall, top at 0. min is the smallest
   33   * of 0 and the values, max the largest, so 0 is always included. y(cents) is
   34   * (max - cents) / (max - min) * height: larger values are higher up. When every value is 0 (or
   35   * there are none), y returns `height` for any argument, never NaN.
   36   */
   37  export function chartScale(values: number[], height: number): ChartScale {
   38    let min = 0;
   39    let max = 0;
   40    for (const v of values) {
   41      if (v < min) min = v;
   42      if (v > max) max = v;
   43    }
   44    if (max === min) {
   45      return { min, max, y: () => height };
   46    }
   47    return {
   48      min,
   49      max,
   50      y: (cents: number) => (max - cents) / (max - min) * height,
   51    };
   52  }
   53  
   54  /** "2026-01" gives "Jan 2026" (en-US, short month), computed in UTC. */
   55  export function shortMonth(month: string): string {
   56    const [year, mo] = month.split("-");
   57    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   58    return d.toLocaleDateString("en-US", {
   59      timeZone: "UTC",
   60      month: "short",
   61      year: "numeric",
   62    });
   63  }
   64  
   65  /**
   66   * The bars, as a fragment of <rect> elements: for each point, one per entry of `show`, side by
   67   * side in `show` order. The x axis is split into points.length equal slots of the plot area
   68   * (PLOT.left onward, PLOT.width wide); the bars of one point take the middle 80% of its slot,
   69   * each the same width. A bar runs between the zero line (PLOT.top + scale.y(0)) and its value
   70   * (PLOT.top + scale.y(cents)): y is the smaller of the two, height their distance, so negative
   71   * values go below zero. A zero value is a rect of height 0. className is `series-<value>`, such
   72   * as "series-out". `cents` of a point is in `show` order. Unique keys.
   73   */
   74  export function ChartBars({ show, points, scale }: SeriesProps): ReactElement {
   75    const slots = points.length;
   76    const slotWidth = PLOT.width / slots;
   77    const barGroupWidth = slotWidth * 0.8;
   78    const barWidth = barGroupWidth / show.length;
   79    const zeroY = PLOT.top + scale.y(0);
   80  
   81    return (
   82      <>
   83        {points.map((point, i) =>
   84          show.map((value, s) => {
   85            const cents =
```

### Tool read_file

```
{"path":"packages/web/src/chart-editor.test.tsx","start_line":400}
```

→

```
  400      expect(view.container.querySelector("figure figcaption strong")!.textContent).toBe("Spending");
  401      expect(view.container.querySelector("figcaption")!.textContent).toContain("January 2026 to February 2026");
  402      screen.getByRole("img", { name: "Spending" });
  403      expect(button("Edit chart Spending").textContent).toBe("Edit");
  404      button("Remove chart Spending");
  405      expect(focused()).toBe(document.body);
  406    });
  407  
  408    it("swaps everything for the form while editing, and returns focus", () => {
  409      const { view, onChange } = figure(chart());
  410      click("Edit chart Spending");
  411      const card = view.container.querySelector("figure")!;
  412      expect(card.querySelector("figcaption")).toBeNull();
  413      expect(screen.queryByRole("button", { name: "Remove chart Spending" })).toBeNull();
  414      screen.getByRole("form", { name: "Edit chart Spending" });
  415      expect(field("Title").value).toBe("Spending");
  416      click("Cancel");
  417      expect(screen.queryByRole("form")).toBeNull();
  418      expect(focused()).toBe(button("Edit chart Spending"));
  419      expect(onChange).not.toHaveBeenCalled();
  420    });
  421  
  422    it("removes after confirming and tells its section", () => {
  423      const { onChange, onRemoved } = figure(chart());
  424      click("Remove chart Spending");
  425      expect(onChange).not.toHaveBeenCalled();
  426      click("Remove chart");
  427      expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/remove", { chartId: "c1" });
  428      expect(onRemoved).toHaveBeenCalledOnce();
  429    });
  430  });
  431  
  432  describe("charts-section", () => {
  433    it("opens the add form in place of the button and returns focus (AC11)", () => {
  434      const { onChange } = section([]);
  435      screen.getByText('No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".');
  436      expect(focused()).toBe(document.body);
  437      click("Add a chart");
  438      screen.getByRole("form", { name: "New chart" });
  439      expect(screen.queryByRole("button", { name: "Add a chart" })).toBeNull();
  440      expect(focused()).toBe(field("Title"));
  441      click("Cancel");
  442      expect(focused()).toBe(button("Add a chart"));
  443      expect(onChange).not.toHaveBeenCalled();
  444    });
  445  
  446    it("closes the add form when the chart arrives", () => {
  447      const { update } = section([]);
  448      click("Add a chart");
  449      set("Title", "Mine");
  450      click("Add chart");
  451      update([], true);
  452      screen.getByRole("form", { name: "New chart" });
  453      update([chart({ title: "Mine" })], false);
  454      expect(screen.queryByRole("form")).toBeNull();
  455      expect(focused()).toBe(button("Add a chart"));
  456      screen.getByRole("button", { name: "Edit chart Mine" });
  457    });
  458  
  459    it("focuses the heading when the limit was reached by adding", () => {
  460      const { update } = section(twenty.slice(0, 19));
  461      click("Add a chart");
  462      set("Title", "C19");
  463      click("Add chart");
  464      update(twenty);
  465      expect(screen.queryByRole("form")).toBeNull();
  466      expect(heading().getAttribute("tabindex")).toBe("-1");
  467      expect(focused()).toBe(heading());
  468    });
  469  
  470    it("says the limit at 20 charts, and editing still works (AC10)", () => {
  471      section(twenty);
  472      screen.getByText("You have 20 charts, the most allowed. Remove one to add another.");
  473      expect(screen.queryByRole("button", { name: "Add a chart" })).toBeNull();
  474      click("Edit chart C03");
  475      screen.getByRole("form", { name: "Edit chart C03" });
  476    });
  477  
  478    it("keeps several forms open through live updates, with their text", () => {
  479      const list = [chart(), chart({ title: "Other" }, "c2")];
  480    
```

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me also check the format.ts for categoryLabel:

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

## Turn 5 (length)

### Thinking

Now I have all the information I need. Let me write the three functions:

1. **ChartPreview** - renders the preview with title, note, and chart body
2. **ChartFields** - renders the form controls and error messages
3. **ChartForm** - the main form component

Let me write them one by one:

### ChartPreview

```tsx
export function ChartPreview({
  draft,
  accounts,
  transactions,
}: {
  draft: ChartDraft;
  accounts: Account[];
  transactions: OverviewTransaction[];
}): ReactElement {
  const { spec } = readDraft(draft);
  
  const data = useMemo(
    () => chartData(chartDataSet(accounts, transactions), spec!),
    [draft, accounts,

## ERROR

no write_function call and no code block; missing: chart-preview, chart-fields, chart-form
