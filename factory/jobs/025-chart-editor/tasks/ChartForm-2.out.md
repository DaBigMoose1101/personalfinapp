# implement ChartForm-2

target: packages/web/src/ChartForm.tsx
markers: chart-form

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be implemented.

I need to implement the `ChartForm` function in `packages/web/src/ChartForm.tsx`. Let me first read the file to understand the existing imports and structure.

Key points from the doc comment:
1. Form with className="plan-form", noValidate, aria-label={name}
2. Name is "New chart" when chartId is undefined, else "Edit chart ${saved title}" (from start.title)
3. State: draft (starting as `start`, keeping the first `start`), and problems (starting {})
4. merchants = merchantOptions(transactions)
5. Renders: <ChartFields> (with id from useId(), titleRef), submit button ("Add chart" or "Save chart"), Cancel button
6. Cancel calls onClose() and sends nothing
7. ChartFields change sets draft and clears problems
8. Title input focused once on form open
9. While saving: submit button has aria-disabled="true", submit does nothing
10. On submit (preventDefault):
    - If saving: nothing
    - If editing and spec unchanged: onClose(), nothing sent
    - problems = chartProblems(draft, charts, merchants, chartId === undefined); if any problems, show them
    - Else clear problems, remember spec in useRef, call onChange with spec (or spec + chartId when editing)
11. useEffect on [charts]: calls onClose() when spec is remembered and charts holds it

Let me read the file first to see the imports and existing structure.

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
   46    const { spec } = readDraft(draft);
   47    const title = draft.title.trim() || "Untitled chart";
   48  
   49    const result = useMemo(() => {
   50      if (spec === null) return null;
   51      const data = chartData(chartDataSet(accounts, transactions), spec);
   52      const named: ChartSpec = { ...spec, title: "Preview" };
   53      const note = chartNote({ id: "preview", spec: named, data });
   54      return { data, named, note };
   55    }, [draft, accounts, transactions, spec]);
   56  
   57    if (spec === null) {
   58      return (
   59        <div role="group" aria-label="Preview" className="chart-preview">
   60          <strong>{title}</strong>
   61          <p>Enter a number of months from 1 to 36 to see the preview.</p>
   62        </div>
   63      );
   64    }
   65  
   66    const { data, named, note } = result;
   67  
   68    return (
   69      <div role="group" aria-label="Preview" className="chart-preview">
   70        <strong>{title}</strong>
   71        {note !== "" && <p className="note">{note}</p>}
   72        <ChartBody spec={named} data={data} />
   73      </div>
   74    );
   75  }
   76  // FACTORY:END chart-preview
   77  
   78  // FACTORY:BEGIN chart-fields
   79  /**
   80   * The form's controls and error lines, as a fragment. Each control is inside its <label>, the
   81   * label's text first, in this order (all controlled by `draft`; every change calls
   82   * onDraft(newDraft) with a new object):
   83   * 1. "Title": <input type="text" ref={titleRef}>.
   84   * 2. "Group b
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

Now let me read the test file to understand what's expected:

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

Now I have a good understanding of the test cases. Let me implement the `ChartForm` function based on the doc comment and tests.

Key points:
1. Form with className="plan-form", noValidate, aria-label={name}
2. Name is "New chart" when chartId is undefined, else "Edit chart ${start.title}"
3. State: draft (starting as `start`, keeping the first `start`), and problems (starting {})
4. merchants = merchantOptions(transactions)
5. Renders: <ChartFields> (with id from useId(), titleRef), submit button ("Add chart" or "Save chart"), Cancel button
6. Cancel calls onClose() and sends nothing
7. ChartFields change sets draft and clears problems
8. Title input focused once on form open
9. While saving: submit button has aria-disabled="true" (never disabled), submit does nothing
10. On submit (preventDefault):
    - If saving: nothing
    - If editing and spec unchanged: onClose(), nothing sent
    - problems = chartProblems(draft, charts, merchants, chartId === undefined); if any problems, show them
    - Else clear problems, remember spec in useRef, call onChange with spec (or spec + chartId when editing)
11. useEffect on [charts]: calls onClose() when spec is remembered and charts holds it

Let me look at the test cases more carefully:

Test "is named, focuses the title and shows a preview":
- form() with no overrides
- screen.getByRole("form", { name: "New chart" })
- expect(focused()).toBe(field("Title"))
- expect(button("Add chart").getAttribute("type")).toBe("submit")
- preview()

Test "is named with the saved title when editing, and keeps that name":
- form({ chartId: "c1", charts: [chart()], start: { ...NEW_CHART, title: "Spending" } })
- set("Title", "Other")
- screen.getByRole("form", { name: "Edit chart Spending" })
- button("Save chart")

Test "adds exactly the spec (AC8)":
- form()
- set("Title", "  Mine ")
- set("Months", " 6 ")
- click("Add chart")
- expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/save", { title: "Mine", type: "bar", show: ["out"], groupBy: "month", months: 6 })
- expect(Object.keys(onChange.mock.calls[0]![1])).not.toContain("chartId")
- expect(onClose).not.toHaveBeenCalled()

Test "edits with chartId and keeps the order of show (AC8)":
- saved = chart({ show: ["net", "in"] })
- form({ chartId: "c1", charts: [saved], start: { ...NEW_CHART, title: "Spending", show: ["net", "in"] } })
- set("Title", "Renamed")
- click("Save chart")
- expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/save", { title: "Renamed", type: "bar", show: ["net", "in"], groupBy: "month", months: 12, chartId: "c1" })

Test "closes an unchanged edit without sending":
- form({ chartId: "c1", charts: [chart()], start: { ...NEW_CHART, title: "Spending" } })
- set("Months", " 12 ")
- update({ start: { ...NEW_CHART, title: "Agent renamed" }, charts: [chart({ title: "Agent renamed" })] })
- expect(field("Title").value).toBe("Spending")
- click("Save chart")
- expect(onClose).toHaveBeenCalledOnce()
- expect(onChange).not.toHaveBeenCalled()

Test "sends nothing for bad input, and shows why":
- form()
- set("Months", "0")
- click("Add chart")
- expect(alerts()).toEqual([BAD_TITLE, BAD_MONTHS])
- expect(field("Title").getAttribute("aria-invalid")).toBe("true")
- set("Title", "Mine")
- expect(alerts()).toEqual([])
- expect(onChange).not.toHaveBeenCalled()
- expect(onClose).not.toHaveBeenCalled()

Test "refuses a merchant without transactions":
- form({ chartId: "c1", charts: [chart({ merchant: "Gone" })], start: { ...NEW_CHART, title: "Spending", merchant: "Gone" } })
- set("Title", "Renamed")
- click("Save chart")
- expect(alerts()).toEqual([BAD_MERCHANT])
- expect(onChange).not.toHaveBeenCalled()

Test "refuses an exact copy when adding":
- form({ charts: [chart()] })
- set("Title", "Spending")
- click("Add chart")
- expect(alerts()).toEqual([DUPLICATE_CHART])
- expect(onChange).not.toHaveBeenCalled()

Test "cancels without sending":
- form()
- set("Title", "Mine")
- click("Cancel")
- expect(onClose).toHaveBeenCalledOnce()
- expect(onChange).not.toHaveBeenCalled()

Test "does nothing on submit while saving":
- form({ saving: true })
- set("Title", "Mine")
- expect(button("Add chart").getAttribute("aria-disabled")).toBe("true")
- expect((button("Add chart") as HTMLButtonElement).disabled).toBe(false)
- click("Add chart")
- fireEvent.submit(screen.getByRole("form", { name: "New chart" }))
- expect(onChange).not.toHaveBeenCalled()
- expect(alerts()).toEqual([])

Test "closes only once the saved chart arrives (AC9)":
- form()
- set("Title", "Mine")
- click("Add chart")
- update({ saving: true })
- update({ saving: false, charts: [] })
- update({ charts: [chart({ title: "Agent's" }, "c2")] })
- expect(onClose).not.toHaveBeenCalled()
- expect(field("Title").value).toBe("Mine")
- update({ charts: [chart({ title: "Agent's" }, "c2"), chart({ title: "Mine" }, "c3")] })
- expect(onClose).toHaveBeenCalled()

Test "waits for the edited chart itself":
- start = { ...NEW_CHART, title: "Spending" }
- form({ chartId: "c1", charts: [chart()], start })
- set("Title", "Mine")
- click("Save chart")
- update({ charts: [chart(), chart({ title: "Mine" }, "c2")] })
- expect(onClose).not.toHaveBeenCalled()
- update({ charts: [chart({ title: "Mine" }), chart({ title: "Mine" }, "c2")] })
- expect(onClose).toHaveBeenCalled()

Test "does not close before it is submitted":
- form()
- set("Title", "Spending")
- update({ charts: [chart()] })
- expect(onClose).not.toHaveBeenCalled()

Now I understand the logic. Let me implement it:

```tsx
export function ChartForm({
  start,
  chartId,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onClose,
}: ChartFormProps): ReactElement {
  const [draft, setDraft] = useState(start);
  const [problems, setProblems] = useState<ChartProblems>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const savedSpec = useRef<ChartSpec | null>(null);
  
  const name = chartId === undefined ? "New chart" : `Edit chart ${start.title}`;
  const merchants = merchantOptions(transactions);
  
  // Focus title once on mount
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  
  // On submit
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    
    // While saving: nothing
    if (saving) return;
    
    // When editing and spec unchanged: onClose(), nothing sent
    if (chartId !== undefined) {
      const currentSpec = readDraft(draft).spec;
      const originalSpec = readDraft(start).spec;
      if (currentSpec && originalSpec && sameChartSpec(currentSpec, originalSpec)) {
        onClose();
        return;
      }
    }
    
    // Check problems
    const newProblems = chartProblems(draft, charts, merchants, chartId === undefined);
    if (Object.keys(newProblems).length > 0) {
      setProblems(newProblems);
      return;
    }
    
    // Clear problems, remember spec, call onChange
    setProblems({});
    const { spec } = readDraft(draft);
    savedSpec.current = spec;
    
    if (chartId !== undefined && spec) {
      onChange("/api/charts/save", { ...spec, chartId });
    } else if (spec) {
      onChange("/api/charts/save", spec);
    }
  };


### Tool write_function

```
{"marker":"chart-form","code":"export function ChartForm({\n  start,\n  chartId,\n  charts,\n  accounts,\n  transactions,\n  categories,\n  saving,\n  onChange,\n  onClose,\n}: ChartFormProps): ReactElement {\n  const [draft, setDraft] = useState(start);\n  const [problems, setProblems] = useState<ChartProblems>({});\n  const titleRef = useRef<HTMLInputElement>(null);\n  const savedSpec = useRef<ChartSpec | null>(null);\n\n  const name = chartId === undefined ? \"New chart\" : `Edit chart ${start.title}`;\n  const merchants = merchantOptions(transactions);\n\n  // Focus title once on mount\n  useEffect(() => {\n    titleRef.current?.focus();\n  }, []);\n\n  // Submit handler\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n\n    // While saving: nothing\n    if (saving) return;\n\n    // When editing and spec unchanged: onClose(), nothing sent\n    if (chartId !== undefined) {\n      const currentSpec = readDraft(draft).spec;\n      const originalSpec = readDraft(start).spec;\n      if (\n        currentSpec &&\n        originalSpec &&\n        sameChartSpec(currentSpec, originalSpec)\n      ) {\n        onClose();\n        return;\n      }\n    }\n\n    // Check problems\n    const newProblems = chartProblems(\n      draft,\n      charts,\n      merchants,\n      chartId === undefined,\n    );\n    if (Object.keys(newProblems).length > 0) {\n      setProblems(newProblems);\n      return;\n    }\n\n    // Clear problems, remember spec, call onChange\n    setProblems({});\n    const { spec } = readDraft(draft);\n    savedSpec.current = spec;\n\n    if (chartId !== undefined && spec) {\n      onChange(\"/api/charts/save\", { ...spec, chartId });\n    } else if (spec) {\n      onChange(\"/api/charts/save\", spec);\n    }\n  };\n\n  // useEffect on [charts]: calls onClose() when spec is remembered and charts holds it\n  useEffect(() => {\n    const spec = savedSpec.current;\n    if (!spec) return;\n\n    const found = charts.some((c) => sameChartSpec(c.spec, spec));\n    if (found) {\n      onClose();\n    }\n  }, [charts, onClose]);\n\n  return (\n    <form\n      className=\"plan-form\"\n      noValidate\n      aria-label={name}\n      onSubmit={handleSubmit}\n    >\n      <ChartFields\n        draft={draft}\n        problems={problems}\n        id={useId()}\n        categories={categories}\n        merchants={merchants}\n        titleRef={titleRef}\n        onDraft={(newDraft) => {\n          setDraft(newDraft);\n          setProblems({});\n        }}\n      />\n      <button type=\"submit\" aria-disabled={saving ? \"true\" : undefined}>\n        {chartId !== undefined ? \"Save chart\" : \"Add chart\"}\n      </button>\n      <button type=\"button\" onClick={onClose}>\n        Cancel\n      </button>\n      <ChartPreview draft={draft} accounts={accounts} transactions={transactions} />\n    </form>\n  );\n}\n"}
```

→

```
OK: wrote 135 lines between the chart-form markers; all functions written
```

## Stopped: every marker written
