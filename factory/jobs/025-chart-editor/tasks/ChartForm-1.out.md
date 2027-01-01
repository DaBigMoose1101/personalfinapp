# implement ChartForm-1

target: packages/web/src/ChartForm.tsx
markers: chart-preview, chart-fields

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the relevant context files to understand the types and helpers available.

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
   69    const show: ChartDraft["show"] = allowed.some((s) => showKey(s) === currentKey) ? draft.show : ["out"];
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
   91  export function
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

Now let me look at the ChartsSection.tsx for ChartBody and chartNote:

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
{"path":"packages/shared/src/categories.ts"}
```

→

```
    1  // The spending categories. Kept free of zod so the dashboard can list them.
    2  export const CATEGORIES = [
    3    "income",
    4    "housing",
    5    "utilities",
    6    "insurance",
    7    "subscriptions",
    8    "groceries",
    9    "dining",
   10    "transport",
   11    "shopping",
   12    "health",
   13    "entertainment",
   14    "travel",
   15    "fees",
   16    "interest",
   17    "transfer",
   18    "card_payment",
   19    "loan_payment",
   20    "other",
   21  ] as const;
   22  
   23  /** The most categories the user can create. */
   24  export const MAX_CUSTOM_CATEGORIES = 50;
   25  /** The longest name of a category the user creates, in code points. */
   26  export const MAX_CATEGORY_NAME = 40;
   27  
   28  /**
   29   * The stored form of a name for a category of the user's own, or null if it can't be one.
   30   * `raw` is put in NFC form, every run of whitespace becomes one space, and it is trimmed. The
   31   * result is refused (null) if it: has a control, format, surrogate or line/paragraph separator
   32   * character (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u); is longer than MAX_CATEGORY_NAME code
   33   * points; has no letter or digit (/[\p{L}\p{N}]/u); or, ignoring case (toLowerCase), equals
   34   * "unlabeled", "__proto__", a CATEGORIES entry, or a CATEGORIES entry with "_" replaced by a
   35   * space ("card payment").
   36   */
   37  export function normalizeCategoryName(raw: string): string | null {
   38    // NFC form, collapse whitespace runs to single space, trim
   39    let name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
   40  
   41    // Check for control, format, surrogate, line/paragraph separator characters
   42    if (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) {
   43      return null;
   44    }
   45  
   46    // Check length in code points
   47    if (Array.from(name).length > MAX_CATEGORY_NAME) {
   48      return null;
   49    }
   50  
   51    // Must contain at least one letter or digit
   52    if (!/[\p{L}\p{N}]/u.test(name)) {
   53      return null;
   54    }
   55  
   56    // Refuse reserved names (case-insensitive)
   57    const lower = name.toLowerCase();
   58    if (lower === "unlabeled" || lower === "__proto__") {
   59      return null;
   60    }
   61  
   62    // Refuse any CATEGORIES entry or entry with "_" replaced by a space
   63    for (const cat of CATEGORIES) {
   64      if (lower === cat.toLowerCase() || lower === cat.replace(/_/g, " ").toLowerCase()) {
   65        return null;
   66      }
   67    }
   68  
   69    return name;
   70  }
```

## Turn 3 (tool_calls)

### Thinking

Now let me look at the Chart.tsx for SHOW_NAMES:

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

## Turn 4 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement both functions.

For `chart-preview`:
- Returns a `<div role="group" aria-label="Preview" className="chart-preview">`
- Contains a `<strong>` with `draft.title.trim()` or "Untitled chart"
- Calls `readDraft(draft)` to get spec
- If spec is null: just a `<p>Enter a number of months from 1 to 36 to see the preview.</p>`
- Otherwise: compute `data = chartData(chartDataSet(accounts, transactions), spec)` in useMemo, `named = { ...spec, title: "Preview" }`, then render `<p className="note">{chartNote({ id: "preview", spec: named, data })}</p>` (if not ""), then `<ChartBody spec={named} data={data} />`
- useMemo depends on draft, accounts, transactions (since readDraft returns new spec each render)

For `chart-fields`:
- Returns a fragment
- Controls in order:
  1. "Title": `<input type="text" ref={titleRef}>` with aria-invalid/describedby when problems.title
  2. "Group by": `<select>` with options Month, Category, Merchant; calls onDraft(withGroupBy(draft, value))
  3. "Type": `<select>` with options from allowedChartTypes(draft.groupBy)
  4. "Show": `<select value={showKey(draft.show)}>`, options from allowedShows(draft.groupBy)
  5. "Months": `<input type="text" inputMode="numeric">`
  6. "Category": `<select>` with "All" option, then CATEGORIES without NOT_CHARTED, then categories
  7. "Merchant": `<select>` with "All" option, then merchants, plus extra option if draft.merchant not in merchants

- After controls, for each problem key: `<p role="alert">{message}</p>`
- Problems for title, months, merchant have aria-invalid and aria-describedby

Let me write the implementations:

### Tool write_function

```
{"marker":"chart-preview","code":"// FACTORY:BEGIN chart-preview\n/**\n * <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">, holding in order:\n * - <strong>: draft.title trimmed, or \"Untitled chart\" when that is empty;\n * - with spec = readDraft(draft).spec: when null,\n *   <p>Enter a number of months from 1 to 36 to see the preview.</p> and nothing more;\n * - otherwise data = chartData(chartDataSet(accounts, transactions), spec), computed in a\n *   useMemo, and `named` = { ...spec, title: \"Preview\" }: <p className=\"note\">{chartNote({ id:\n *   \"preview\", spec: named, data })}</p> (left out when the note is \"\"), then\n *   <ChartBody spec={named} data={data} />.\n * Call the useMemo unconditionally (readDraft returns a new spec on every render, so depend on\n * draft, accounts and transactions). Makes no request.\n */\nexport function ChartPreview({\n  draft,\n  accounts,\n  transactions,\n}: {\n  draft: ChartDraft;\n  accounts: Account[];\n  transactions: OverviewTransaction[];\n}): ReactElement {\n  const { spec } = readDraft(draft);\n  const title = draft.title.trim() || \"Untitled chart\";\n\n  const result = useMemo(() => {\n    if (spec === null) return null;\n    const data = chartData(chartDataSet(accounts, transactions), spec);\n    const named: ChartSpec = { ...spec, title: \"Preview\" };\n    const note = chartNote({ id: \"preview\", spec: named, data });\n    return { data, named, note };\n  }, [draft, accounts, transactions, spec]);\n\n  if (spec === null) {\n    return (\n      <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">\n        <strong>{title}</strong>\n        <p>Enter a number of months from 1 to 36 to see the preview.</p>\n      </div>\n    );\n  }\n\n  const { data, named, note } = result;\n\n  return (\n    <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">\n      <strong>{title}</strong>\n      {note !== \"\" && <p className=\"note\">{note}</p>}\n      <ChartBody spec={named} data={data} />\n    </div>\n  );\n}\n// FACTORY:END chart-preview"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 5 (tool_calls)

### Thinking

I need to write the function without the FACTORY marker lines. Let me fix that.

### Tool write_function

```
{"marker":"chart-preview","code":"/**\n * <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">, holding in order:\n * - <strong>: draft.title trimmed, or \"Untitled chart\" when that is empty;\n * - with spec = readDraft(draft).spec: when null,\n *   <p>Enter a number of months from 1 to 36 to see the preview.</p> and nothing more;\n * - otherwise data = chartData(chartDataSet(accounts, transactions), spec), computed in a\n *   useMemo, and `named` = { ...spec, title: \"Preview\" }: <p className=\"note\">{chartNote({ id:\n *   \"preview\", spec: named, data })}</p> (left out when the note is \"\"), then\n *   <ChartBody spec={named} data={data} />.\n * Call the useMemo unconditionally (readDraft returns a new spec on every render, so depend on\n * draft, accounts and transactions). Makes no request.\n */\nexport function ChartPreview({\n  draft,\n  accounts,\n  transactions,\n}: {\n  draft: ChartDraft;\n  accounts: Account[];\n  transactions: OverviewTransaction[];\n}): ReactElement {\n  const { spec } = readDraft(draft);\n  const title = draft.title.trim() || \"Untitled chart\";\n\n  const result = useMemo(() => {\n    if (spec === null) return null;\n    const data = chartData(chartDataSet(accounts, transactions), spec);\n    const named: ChartSpec = { ...spec, title: \"Preview\" };\n    const note = chartNote({ id: \"preview\", spec: named, data });\n    return { data, named, note };\n  }, [draft, accounts, transactions, spec]);\n\n  if (spec === null) {\n    return (\n      <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">\n        <strong>{title}</strong>\n        <p>Enter a number of months from 1 to 36 to see the preview.</p>\n      </div>\n    );\n  }\n\n  const { data, named, note } = result;\n\n  return (\n    <div role=\"group\" aria-label=\"Preview\" className=\"chart-preview\">\n      <strong>{title}</strong>\n      {note !== \"\" && <p className=\"note\">{note}</p>}\n      <ChartBody spec={named} data={data} />\n    </div>\n  );\n}"}
```

→

```
OK: wrote 51 lines between the chart-preview markers; still to write: chart-fields
```

## Turn 6 (tool_calls)

### Thinking

Good, now let me write the chart-fields function. I need to carefully follow the specification:

1. "Title": `<input type="text" ref={titleRef}>` - controlled by draft.title, with aria-invalid/describedby when problems.title
2. "Group by": `<select>` with month "Month", category "Category", merchant "Merchant"; calls onDraft(withGroupBy(draft, value))
3. "Type": `<select>` with one option per allowedChartTypes(draft.groupBy): bar "Bar", line "Line"
4. "Show": `<select value={showKey(draft.show)}>`, one option per allowedShows(draft.groupBy): value showKey(show), text SHOW_NAMES[that key]. A change sets show to the allowedShows entry with that key.
5. "Months": `<input type="text" inputMode="numeric">`
6. "Category": `<select>`: value "" "All", then CATEGORIES without NOT_CHARTED, then categories (user's own), each option's text categoryLabel(name)
7. "Merchant": `<select>`: value "" "All", then each of merchants; when draft.merchant is not "" and not in merchants, one more option with value draft.merchant and text `${draft.merchant} (no transactions)`

After controls, for each key in problems, `<p role="alert">{message}</p>`. Those for title, months, merchant have id `${id}-title`, `${id}-months`, `${id}-merchant`, and their control has aria-invalid="true" and aria-describedby that id.

Let me look at the label markup example from MetricsSection around line 465:

### Tool read_file

```
{"path":"packages/web/src/MetricsSection.tsx","start_line":455,"end_line":480}
```

→

```
  455      if (!metrics.some((m) => m.spec.name === trimmedName)) {
  456        setSubmittedName(trimmedName);
  457      }
  458  
  459      onChange("/api/metrics/add", payload);
  460    };
  461  
  462    return (
  463      <details>
  464        <summary>Add a metric</summary>
  465        <form className="plan-form" noValidate onSubmit={handleSubmit}>
  466          <label>
  467            Name
  468            <input
  469              type="text"
  470              value={name}
  471              onChange={(e) => setName(e.target.value)}
  472              aria-invalid={nameBad ? "true" : undefined}
  473              aria-describedby={nameBad ? nameId : undefined}
  474            />
  475          </label>
  476          {nameBad && <p role="alert" id={nameId}>{BAD_NAME}</p>}
  477  
  478          <label>
  479            Calculate
  480            <select
[lines 455-480 of 638]
```

## Turn 7 (tool_calls)

### Thinking

Good, so the label pattern is:
```jsx
<label>
  Label text
  <input ... />
</label>
```

Now let me implement chart-fields:

### Tool write_function

```
{"marker":"chart-fields","code":"/**\n * The form's controls and error lines, as a fragment. Each control is inside its <label>, the\n * label's text first, in this order (all controlled by `draft`; every change calls\n * onDraft(newDraft) with a new object):\n * 1. \"Title\": <input type=\"text\" ref={titleRef}>.\n * 2. \"Group by\": <select> with month \"Month\", category \"Category\", merchant \"Merchant\"; a change\n *    calls onDraft(withGroupBy(draft, value)).\n * 3. \"Type\": <select> with one option per allowedChartTypes(draft.groupBy): bar \"Bar\", line\n *    \"Line\".\n * 4. \"Show\": <select value={showKey(draft.show)}> with one option per\n *    allowedShows(draft.groupBy): value showKey(show), text SHOW_NAMES[that key]. A change sets\n *    `show` to the allowedShows entry with that key.\n * 5. \"Months\": <input type=\"text\" inputMode=\"numeric\">.\n * 6. \"Category\": <select>: value \"\" \"All\", then CATEGORIES without NOT_CHARTED, then\n *    `categories` (the user's own), each option's text categoryLabel(name).\n * 7. \"Merchant\": <select>: value \"\" \"All\", then each of `merchants`; when draft.merchant is not \"\"\n *    and not in `merchants`, one more option with value draft.merchant and the text\n *    `${draft.merchant} (no transactions)` (one string).\n * After the controls, for each key set in `problems`, <p role=\"alert\">{message}</p>. Those for\n * title, months and merchant have id `${id}-title`, `${id}-months` and `${id}-merchant`, and\n * their control then has aria-invalid=\"true\" and aria-describedby that id (otherwise neither\n * attribute). The duplicate line belongs to no control.\n * Label text: keep the <label> holding only its words and its control, so the accessible name is\n * the label text.\n */\nexport function ChartFields({\n  draft,\n  problems,\n  id,\n  categories,\n  merchants,\n  titleRef,\n  onDraft,\n}: {\n  draft: ChartDraft;\n  problems: ChartProblems;\n  id: string;\n  categories: Category[];\n  merchants: string[];\n  titleRef: RefObject<HTMLInputElement | null>;\n  onDraft: (draft: ChartDraft) => void;\n}): ReactElement {\n  const titleBad = problems.title !== undefined;\n  const monthsBad = problems.months !== undefined;\n  const merchantBad = problems.merchant !== undefined;\n\n  const groupByOptions: { value: ChartSpec[\"groupBy\"]; label: string }[] = [\n    { value: \"month\", label: \"Month\" },\n    { value: \"category\", label: \"Category\" },\n    { value: \"merchant\", label: \"Merchant\" },\n  ];\n\n  const typeOptions = allowedChartTypes(draft.groupBy).map((t) => ({\n    value: t,\n    label: t.charAt(0).toUpperCase() + t.slice(1),\n  }));\n\n  const showOptions = allowedShows(draft.groupBy);\n\n  const filteredCategories = CATEGORIES.filter((c) => !NOT_CHARTED.includes(c));\n\n  return (\n    <>\n      <label>\n        Title\n        <input\n          type=\"text\"\n          ref={titleRef}\n          value={draft.title}\n          onChange={(e) => onDraft({ ...draft, title: e.target.value })}\n          aria-invalid={titleBad ? \"true\" : undefined}\n          aria-describedby={titleBad ? `${id}-title` : undefined}\n        />\n      </label>\n      <label>\n        Group by\n        <select\n          value={draft.groupBy}\n          onChange={(e) => onDraft(withGroupBy(draft, e.target.value as ChartSpec[\"groupBy\"]))}\n        >\n          {groupByOptions.map((opt) => (\n            <option key={opt.value} value={opt.value}>\n              {opt.label}\n            </option>\n          ))}\n        </select>\n      </label>\n      <label>\n        Type\n        <select\n          value={draft.type}\n          onChange={(e) => onDraft({ ...draft, type: e.target.value as ChartSpec[\"type\"] })}\n        >\n          {typeOptions.map((opt) => (\n            <option key={opt.value} value={opt.value}>\n              {opt.label}\n            </option>\n          ))}\n        </select>\n      </label>\n      <label>\n        Show\n        <select\n      
```

→

```
OK: wrote 175 lines between the chart-fields markers; all functions written
```

## Stopped: every marker written
