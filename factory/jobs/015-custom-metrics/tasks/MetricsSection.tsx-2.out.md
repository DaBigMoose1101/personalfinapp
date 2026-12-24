# implement MetricsSection.tsx-2

target: packages/web/src/MetricsSection.tsx
markers: metric-form

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing structure, imports, types, and constants.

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
   36    const { operation, of, ratioTo, groupBy, months, fullMonths, category, merchant } = spec;
   37  
   38    // Part 1: operation + money descriptor
   39    let x: string;
   40    let prefix: string;
   41    switch (operation) {
   42      case "sum":
   43        x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
   44        prefix = "Total";
   45        break;
   46      case "average":
   47        x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
   48        prefix = "Average";
   49        break;
   50      case "count":
   51        x = of === "net" ? "money in or out" : of === "in" ? "money in" : "money out";
   52        prefix = "Number of transactions with";
   53        break;
   54      case "ratio":
   55        x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
   56        const shareOf = ratioTo === "in" ? "all money in" : "all money out";
   57        return `${x.charAt(0).toUpperCase() + x.slice(1)} as a share of ${shareOf}`;
   58      case "change":
   59        x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
   60        prefix = "Change in";
   61        break;
   62      default:
   63        throw new Error("unknown operation");
   64    }
   65  
   66    let parts: string[] = [];
   67    parts.push(`${prefix} ${x}`);
   68  
   69    // Part 2: category and merchant
   70    if (category !== undefined)
```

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

## Turn 2 (tool_calls)

### Thinking

Let me read the helper files to understand the types and functions I need to use.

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
{"path":"packages/shared/src/bank-text.ts"}
```

→

```
    1  // Makes bank text safe to hand to an agent. No zod.
    2  
    3  /**
    4   * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
    5   * 1. Replace each control, format, surrogate, line separator or paragraph separator character
    6   *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
    7   * 2. Collapse each run of whitespace to one space, and trim.
    8   * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
    9   *    spaces or hyphens) with "[number]".
   10   * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
   11   *    Count and cut by code point (Array.from), never splitting a surrogate pair.
   12   * There is no fallback: if a step fails (only for input far beyond any bank text), the error
   13   * is thrown. Never catch it and return the input, which would be unmasked.
   14   */
   15  export function cleanBankText(text: string): string {
   16    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
   17    let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");
   18  
   19    // Step 2: Collapse each run of whitespace to one space, and trim.
   20    result = result.replace(/\s+/g, " ").trim();
   21  
   22    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
   23    result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");
   24  
   25    // Step 4: Truncate to 120 code points if longer, adding "...".
   26    if (Array.from(result).length > 120) {
   27      result = Array.from(result).slice(0, 117).join("") + "...";
   28    }
   29  
   30    return result;
   31  }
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

### Tool read_file

```
{"path":"packages/shared/src/labels.ts"}
```

→

```
    1  // Which category each transaction has. Pure functions; only types from schemas.ts, so no zod.
    2  import { cleanBankText } from "./bank-text.ts";
    3  import type { Category, Label, Transaction } from "./schemas.ts";
    4  
    5  /** What the user has chosen for one merchant, by their own labels and their approved rule. */
    6  export type MerchantChoice = {
    7    merchant: string;
    8    /** The category to use for its other transactions, or null if the choices conflict. */
    9    use: Category | null;
   10    conflicting: boolean;
   11    rule: Category | null;
   12    choices: { category: Category; count: number }[];
   13  };
   14  
   15  /** The stored data that decides categories: `labels` is by transaction id, `rules` by merchant. */
   16  export type LabelSources = {
   17    transactions: Transaction[];
   18    labels: Record<string, Label>;
   19    rules: Record<string, Category>;
   20  };
   21  
   22  /** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
   23  export function cleanMerchant(merchant: string | null): string | null {
   24    if (merchant === null) return null;
   25    const cleaned = cleanBankText(merchant);
   26    return cleaned === "" ? null : cleaned;
   27  }
   28  
   29  /**
   30   * The winning label of each transaction, keyed by transaction id. For each transaction of
   31   * sources.transactions, the first that exists:
   32   * 1. its own stored label with setBy "user" (that label);
   33   * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and
   34   *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: "user" };
   35   * 3. its own stored label with setBy "agent";
   36   * 4. nothing: the transaction is left out.
   37   * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose
   38   * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so
   39   * ids and merchants like "constructor" are safe) and the result is built with Object.fromEntries.
   40   * Changes none of its inputs.
   41   */
   42  export function effectiveLabels(sources: LabelSources): Record<string, Label> {
   43    const entries: [string, Label][] = [];
   44  
   45    for (const tx of sources.transactions) {
   46      let label: Label | undefined;
   47  
   48      // 1. User label
   49      if (Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id]!.setBy === "user") {
   50        label = sources.labels[tx.id]!;
   51      }
   52      // 2. Rule label
   53      else {
   54        const ruleKey = cleanMerchant(tx.merchant);
   55        if (ruleKey !== null && Object.hasOwn(sources.rules, ruleKey)) {
   56          label = { category: sources.rules[ruleKey]!, setBy: "user" };
   57        }
   58      }
   59      // 3. Agent label
   60      if (label === undefined && Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id]!.setBy === "agent") {
   61        label = sources.labels[tx.id]!;
   62      }
   63  
   64      if (label !== undefined) {
   65        entries.push([tx.id, label]);
   66      }
   67    }
   68  
   69    return Object.fromEntries(entries);
   70  }
   71  
   72  /**
   73   * What a rule `merchant` -> `category` would do. `matching`: how many transactions have
   74   * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).
   75   * `changing`: how many transactions would have a different effective category (effectiveLabels,
   76   * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the
   77   * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use
   78   * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of
   79   * its inputs.
   80   */
   81  export function ruleEffect(
   82    source
```

## Turn 3 (tool_calls)

### Thinking

Now let me also read the format.ts and the OverviewMetric/OverviewMetricProposal types to understand the data structures better.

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

## Turn 4 (tool_calls)

### Thinking

Now let me look at the schemas to understand the MetricSpec type better.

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

## Turn 5 (tool_calls)

### Thinking

Now I have a good understanding of the types and the codebase. Let me also check the DebtPayoffSection.tsx to see the form error pattern mentioned in the context.

### Tool read_file

```
{"path":"packages/web/src/DebtPayoffSection.tsx"}
```

→

```
    1  // Two ways to pay off cards and loans side by side, and the forms for what the user enters.
    2  import type { Debt, DebtPayoff, PayoffPlan } from "@finapp/shared/debt-payoff";
    3  import { formatCents, parseDollarsOrZero, parsePercent } from "@finapp/shared/money";
    4  import { useId, useState, type FormEvent, type ReactElement } from "react";
    5  import type { Change } from "./changes.ts";
    6  import { formatMonth } from "./format.ts";
    7  
    8  const BAD_AMOUNT = "Enter an amount from $0.00 to $10,000,000.00.";
    9  const BAD_RATE = "Enter a rate from 0 to 100, such as 22.99.";
   10  
   11  type Saving = { saving: boolean; onChange: Change };
   12  
   13  /**
   14   * 1 gives "1 month", any other n gives "n months". With a payoffMonth ("YYYY-MM") that is not
   15   * null or undefined, followed by ", " and formatMonth(payoffMonth), in one string:
   16   * monthsText(6, "2027-06") is "6 months, June 2027"; monthsText(6, null) and monthsText(6) are
   17   * "6 months".
   18   */
   19  function monthsText(months: number, payoffMonth?: string | null): string {
   20    const base = months === 1 ? "1 month" : `${months} months`;
   21    if (payoffMonth) return `${base}, ${formatMonth(payoffMonth)}`;
   22    return base;
   23  }
   24  
   25  /**
   26   * <div className="table-scroll" tabIndex={0}> with <table aria-label="Your debts">: a <thead> row
   27   * of <th scope="col">: Name, Owed, Rate, Minimum payment (Owed, Rate and Minimum payment have
   28   * className="amount"); a <tbody> with one <tr key={accountId}> per debt, in order:
   29   * <th scope="row" className="name-cell">{name}</th>, then three <td className="amount">:
   30   * formatCents(owedCents); `${aprPercent}%` ("22.99%", "0%"); formatCents(minimumCents). A null
   31   * rate or minimum shows "Not known" (0 is known). Names are bank text: only ever React text.
   32   */
   33  function DebtsTable({ debts }: { debts: Debt[] }): ReactElement {
   34    return (
   35      <div className="table-scroll" tabIndex={0}>
   36        <table aria-label="Your debts">
   37          <thead>
   38            <tr>
   39              <th scope="col">Name</th>
   40              <th scope="col" className="amount">Owed</th>
   41              <th scope="col" className="amount">Rate</th>
   42              <th scope="col" className="amount">Minimum payment</th>
   43            </tr>
   44          </thead>
   45          <tbody>
   46            {debts.map((d) => (
   47              <tr key={d.accountId}>
   48                <th scope="row" className="name-cell">{d.name}</th>
   49                <td className="amount">{formatCents(d.owedCents)}</td>
   50                <td className="amount">{d.aprPercent !== null ? `${d.aprPercent}%` : "Not known"}</td>
   51                <td className="amount">{d.minimumCents !== null ? formatCents(d.minimumCents) : "Not known"}</td>
   52              </tr>
   53            ))}
   54          </tbody>
   55        </table>
   56      </div>
   57    );
   58  }
   59  
   60  /**
   61   * <form className="plan-form" noValidate> for one debt, with only the fields the lender did not
   62   * supply:
   63   *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type="text" inputMode="decimal"></label>
   64   *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type="text" inputMode="decimal"></label>
   65   * then the errors, then <button type="submit" aria-label={`Save terms for ${name}`}>Save terms</button>.
   66   * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the
   67   * saved value, so a new `debt` from a live update never replaces typed text, and an untouched
   68   * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)
   69   * ("325.00"; 0 gives "0.00"); "" when null.
   70   * Submit (preventDefault). While `saving` do nothing at all. For each field s
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (39343 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":39343,"n_ctx":32768}}
