# implement charts

target: packages/shared/src/charts.ts
markers: allowed-shows, allowed-chart-types, show-key, chart-data-set

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, types, and imports.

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

Good, I can see the full file. Now let me check the types to understand `Show`, `GroupBy`, `ChartSpec`, `Account`, `DataSet`, and `OverviewTransaction`.

Let me also check the test file to understand what the expected behavior is.

### Tool read_file

```
{"path":"packages/shared/src/chart-choices.test.ts"}
```

→

```
    1  // 025: the choices a chart offers, and the data the browser preview is computed from.
    2  import { describe, expect, it } from "vitest";
    3  import { allowedChartTypes, allowedShows, chartDataSet, sameChartSpec, showKey } from "./charts.ts";
    4  import type { OverviewTransaction } from "./overview.ts";
    5  import { chartSpecSchema, type Account, type ChartSpec } from "./schemas.ts";
    6  
    7  const GROUPS = ["month", "category", "merchant"] as const;
    8  const ALL_SHOWS: ChartSpec["show"][] = [["in"], ["out"], ["net"], ["in", "out"], ["in", "net"], ["out", "net"], ["in", "out", "net"]];
    9  
   10  describe("allowed-shows", () => {
   11    it("lists every combination by month, in order", () => {
   12      expect(allowedShows("month")).toEqual(ALL_SHOWS);
   13      expect(allowedShows("category")).toEqual([["out"]]);
   14      expect(allowedShows("merchant")).toEqual([["in"], ["out"]]);
   15    });
   16  
   17    it("gives new arrays each time", () => {
   18      allowedShows("month")[0]!.push("net");
   19      expect(allowedShows("month")[0]).toEqual(["in"]);
   20    });
   21  });
   22  
   23  describe("allowed-chart-types", () => {
   24    it("offers lines only by month", () => {
   25      expect(allowedChartTypes("month")).toEqual(["bar", "line"]);
   26      expect(allowedChartTypes("category")).toEqual(["bar"]);
   27      expect(allowedChartTypes("merchant")).toEqual(["bar"]);
   28    });
   29  
   30    it("agrees with the schema for every type, grouping and show (AC2)", () => {
   31      let accepted = 0;
   32      for (const type of ["bar", "line"] as const) {
   33        for (const groupBy of GROUPS) {
   34          for (const show of ALL_SHOWS) {
   35            const offered = allowedChartTypes(groupBy).includes(type)
   36              && allowedShows(groupBy).some((s) => showKey(s) === showKey(show));
   37            const ok = chartSpecSchema.safeParse({ title: "T", type, show, groupBy, months: 12 }).success;
   38            expect([type, groupBy, show, offered]).toEqual([type, groupBy, show, ok]);
   39            if (ok) accepted++;
   40          }
   41        }
   42      }
   43      expect(accepted).toBe(17);
   44    });
   45  });
   46  
   47  describe("show-key", () => {
   48    it("orders the values in, out, net without changing its input", () => {
   49      const show: ChartSpec["show"] = ["net", "in"];
   50      expect(showKey(show)).toBe("in,net");
   51      expect(show).toEqual(["net", "in"]);
   52      expect(showKey(["net", "out", "in"])).toBe("in,out,net");
   53      expect(showKey(["out"])).toBe("out");
   54    });
   55  });
   56  
   57  describe("sameChartSpec in shared", () => {
   58    it("compares every field and the order of show", () => {
   59      const spec: ChartSpec = { title: "T", type: "bar", show: ["in", "out"], groupBy: "month", months: 12 };
   60      expect(sameChartSpec(spec, { ...spec, category: undefined })).toBe(true);
   61      expect(sameChartSpec(spec, { ...spec, show: ["out", "in"] })).toBe(false);
   62      expect(sameChartSpec(spec, { ...spec, merchant: "Shop" })).toBe(false);
   63    });
   64  });
   65  
   66  describe("chart-data-set", () => {
   67    const accounts: Account[] = [
   68      { id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 1, creditLimitCents: null },
   69    ];
   70    const tx = (id: string, category: string | null): OverviewTransaction => ({
   71      id, accountId: "a1", date: "2026-01-02", amountCents: -5, description: "X", merchant: null,
   72      pending: false, pendingTransactionId: null, category, receipt: null,
   73    });
   74  
   75    it("labels the categorized transactions only, safely for any id", () => {
   76      const transactions = [tx("t1", "dining"), tx("t2", null), tx("__proto__", "fees"), tx("constructor", null)];
   77      const copy = structuredClone(transactions);
   78      const data = chartDataSet(accou
```

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":100,"end_line":180}
```

→

```
  100  /** What a chart can show: money in, money out, or in minus out. */
  101  const chartValue = z.enum(["in", "out", "net"]);
  102  /** Categories that are never money in or out, so a chart of one would always be empty. */
  103  const NEVER_IN_OR_OUT = ["transfer", "card_payment", "loan_payment"];
  104  
  105  /**
  106   * The fields of a chart spec, shared by chartSpecSchema and the save_chart tool's input (which
  107   * adds a default and a chartId). Use them with checkChartFields.
  108   */
  109  export const chartFields = {
  110    title: z.string().min(1).max(80).refine((value) => cleanBankText(value) === value),
  111    type: z.enum(["bar", "line"]),
  112    show: z
  113      .array(chartValue)
  114      .min(1)
  115      .max(3)
  116      .refine((values) => new Set(values).size === values.length),
  117    groupBy: z.enum(["month", "category", "merchant"]),
  118    months: z.int().min(1).max(36),
  119    category: categorySchema.refine((value) => !NEVER_IN_OR_OUT.includes(value)).optional(),
  120    merchant: z.string().min(1).max(240).refine((value) => value !== "__proto__").optional(),
  121  };
  122  
  123  /** The fields that limit one another. */
  124  export type ChartShape = {
  125    type: "bar" | "line";
  126    show: ("in" | "out" | "net")[];
  127    groupBy: "month" | "category" | "merchant";
  128  };
  129  
  130  /**
  131   * The rules between a chart's fields, for superRefine. Adds one issue per broken rule with
  132   * ctx.addIssue({ code: "custom", path: [...], message }), and never throws:
  133   * - type "line" with a groupBy other than "month": path ["type"];
  134   * - groupBy "category" with a `show` other than exactly ["out"]: path ["show"];
  135   * - groupBy "merchant" with a `show` other than exactly ["in"] or exactly ["out"]: path ["show"].
  136   * These are about groupBy, not about the optional category and merchant filters, which may go
  137   * with any `show`. Each message says the rule in words.
  138   */
  139  export function checkChartFields(value: ChartShape, ctx: z.RefinementCtx): void {
  140    // type "line" requires groupBy "month"
  141    if (value.type === "line" && value.groupBy !== "month") {
  142      ctx.addIssue({ code: "custom", path: ["type"], message: '"line" type requires groupBy "month"' });
  143    }
  144  
  145    // groupBy "category" requires show exactly ["out"]
  146    if (value.groupBy === "category") {
  147      const valid = value.show.length === 1 && value.show[0] === "out";
  148      if (!valid) {
  149        ctx.addIssue({ code: "custom", path: ["show"], message: '"category" groupBy requires show exactly ["out"]' });
  150      }
  151    }
  152  
  153    // groupBy "merchant" requires show exactly ["in"] or exactly ["out"]
  154    if (value.groupBy === "merchant") {
  155      const valid =
  156        (value.show.length === 1 && value.show[0] === "in") ||
  157        (value.show.length === 1 && value.show[0] === "out");
  158      if (!valid) {
  159        ctx.addIssue({ code: "custom", path: ["show"], message: '"merchant" groupBy requires show exactly ["in"] or exactly ["out"]' });
  160      }
  161    }
  162  }
  163  
  164  /** charts/<uuid>.json: what one chart shows. The numbers are computed when it is read. */
  165  export const chartSpecSchema = z.strictObject(chartFields).superRefine(checkChartFields);
  166  export type ChartSpec = z.infer<typeof chartSpecSchema>;
  167  
  168  /** Categories nobody can budget for: money coming in, or moving between the user's accounts. */
  169  const NOT_SPENDING = ["income", "transfer", "card_payment", "loan_payment"];
  170  export const budgetCategorySchema = categorySchema.refine((value) => !NOT_SPENDING.includes(value));
  171  
  172  export const goalNameSchema = z
  173    .string()
  174    .min(1)
  175    .max(60)
  176    .refine((value) => cleanBankText(value) === value && value !== "__proto__");
  177  
  178  /** A budget's limit or a
```

### Tool read_file

```
{"path":"packages/shared/src/reports.ts"}
```

→

```
    1  // The finished numbers behind the read tools. Pure functions; no zod at run time.
    2  // Every money value is a string from formatCents, summed in integer cents first. Text from banks
    3  // and merchants is cleaned with cleanBankText and appears only inside an `untrusted` object.
    4  import type { CashFlowInput, CategoriesInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
    5  import { cleanBankText } from "./bank-text.ts";
    6  import { CATEGORIES } from "./categories.ts";
    7  import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
    8  import { costCuts, type CostCut } from "./cost-cuts.ts";
    9  import type { DebtPayoff, PayoffPlan } from "./debt-payoff.ts";
   10  import { cashForecast, type Cadence, type CashForecast, type Direction } from "./forecast.ts";
   11  import { cleanMerchant, merchantChoices, type LabelSources } from "./labels.ts";
   12  import { formatCents } from "./money.ts";
   13  import { spendingLimit, type LimitItem } from "./spending-limit.ts";
   14  import type { Account, Category, Label, Transaction } from "./schemas.ts";
   15  import { weeklyBudget } from "./weekly-budget.ts";
   16  
   17  export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
   18  
   19  /** An input that is well formed but names something that doesn't exist. */
   20  export class ReportInputError extends Error {
   21    override name = "ReportInputError";
   22  }
   23  
   24  export type Totals = { in: string; out: string; net: string };
   25  
   26  export type AccountsReport = {
   27    totals: { cash: string; owed: string; net: string };
   28    transactionDates: { from: string; to: string } | null;
   29    accounts: {
   30      id: string;
   31      type: Account["type"];
   32      balance: string;
   33      creditLimit: string | null;
   34      untrusted: { name: string; institution: string };
   35    }[];
   36  };
   37  
   38  export type TransactionRow = {
   39    id: string;
   40    date: string;
   41    accountId: string;
   42    amount: string;
   43    category: Category | null;
   44    pending: boolean;
   45    untrusted: { merchant: string | null; description: string };
   46  };
   47  
   48  export type TransactionsReport = {
   49    total: number;
   50    totals: Totals;
   51    nextOffset: number | null;
   52    transactions: TransactionRow[];
   53  };
   54  
   55  export type CashFlowReport = {
   56    totals: Totals;
   57    earlierMonths: number;
   58    months: ({ month: string } & Totals)[];
   59  };
   60  
   61  /** A group has `category` or `untrusted`, never both. */
   62  export type Group = {
   63    category?: Category | null;
   64    untrusted?: { merchant: string | null };
   65    amount: string;
   66    share: string | null;
   67    count: number;
   68  };
   69  
   70  export type Side = { groups: Group[]; rest: { groups: number; count: number; amount: string } | null };
   71  
   72  export type MoneyFlowReport = {
   73    period: { from: string; to: string } | null;
   74    totals: Totals;
   75    comesFrom: Side;
   76    goesTo: Side;
   77  };
   78  
   79  /** One month's spending by category. `total` and each amount are formatCents strings. */
   80  export type MonthlySpending = { month: string; total: string; groups: Group[] };
   81  
   82  export type CategoriesReport = {
   83    builtIn: Category[];
   84    /** The categories the user created. */
   85    yours: Category[];
   86    totalMerchants: number;
   87    merchants: {
   88      use: Category | null;
   89      conflicting: boolean;
   90      rule: Category | null;
   91      yourChoices: { category: Category; count: number }[];
   92      untrusted: { merchant: string };
   93    }[];
   94  };
   95  
   96  /** The cash forecast as the agent sees it: money as text, names only inside `untrusted`. */
   97  export type ForecastReport = {
   98    asOf: string | nul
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
   10  import type { WeeklyBudget } from "./weekly-budget.ts";
   11  import type { Account, Category, ChartSpec, MetricSpec, Transaction } from "./schemas.ts";
   12  
   13  /** The email receipt behind a transaction. */
   14  export type OverviewReceiptRef = { id: string; merchant: string; date: string; subject: string };
   15  export type OverviewTransaction = Transaction & { category: Category | null; receipt: OverviewReceiptRef | null };
   16  
   17  /** A receipt that matches no transaction: an expense only if the user approves it. */
   18  export type OverviewReceiptSuggestion = {
   19    id: string;
   20    merchant: string;
   21    amountCents: number;
   22    date: string;
   23    subject: string;
   24    receivedAt: string;
   25    mentionsRefund: boolean;
   26    possibleDuplicate: boolean;
   27  };
   28  /** A receipt that matches several transactions: the user says which. */
   29  export type OverviewReceiptChoice = OverviewReceiptSuggestion & { candidateIds: string[] };
   30  
   31  /** An approved rule, with how many transactions have its merchant. */
   32  export type OverviewRule = { merchant: string; category: Category; matching: number };
   33  
   34  /** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
   35  export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };
   36  
   37  /** An approved monthly budget; `spentCents` is for the newest month with data. */
   38  export type OverviewBudget = { category: Category; limitCents: number; spentCents: number };
   39  /** An approved savings goal. */
   40  export type OverviewGoal = { name: string; targetCents: number; targetDate: string | null };
   41  /** A suggested budget; `currentLimitCents` is the limit approval would replace, or null. */
   42  export type OverviewBudgetProposal = OverviewBudget & { id: string; currentLimitCents: number | null };
   43  /** A suggested goal; `current` is the goal approval would replace, or null. */
   44  export type OverviewGoalProposal = OverviewGoal & {
   45    id: string;
   46    current: { targetCents: number; targetDate: string | null } | null;
   47  };
   48  
   49  /** A saved chart with its numbers. */
   50  export type OverviewChart = { id: string; spec: ChartSpec; data: ChartData };
   51  
   52  /** A saved metric with its result. */
   53  export type OverviewMetric = { id: string; spec: MetricSpec; result: MetricResult };
   54  /** A suggested metric; `replaces` says a saved metric has its name. */
   55  export type OverviewMetricProposal = OverviewMetric & { replaces: boolean };
   56  
   57  export interface Overview {
   58    /** Goes up with every change the app makes; see GET /api/revision. */
   59    revision: number;
   60    /** Which data set this is. */
   61    dataSet: "sample" | "sandbox" | "production";
   62    accounts: Account[];
   63    transactions: OverviewTransaction[];
   64    cashFlow: MonthlyCashFlow[];
   65    /** The user's own categories, in the order they were created. */
   66    categories: Category[];
   67    spending: MonthlySpending[];
   68    /** Sorted by merchant (plain <). */
   69    rules: OverviewRule[];
   70    /** Sorted by merchant (plain <). */
   71    ruleProposals: OverviewRuleProposal[];
   72    /** Sorted by title, then id (plain <). */
   73    charts: OverviewChart[];
   74    /** Sorted by category (plain <). */
   75 
```

## Turn 3 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me also check what `Label` type looks like and `Transaction` type from schemas.ts to understand the `chartDataSet` function better.

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":1,"end_line":100}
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

## Turn 4 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement the four functions:

1. `allowedShows(groupBy: GroupBy): Show[]` - Returns the valid show values for each groupBy type
2. `allowedChartTypes(groupBy: GroupBy): ChartSpec["type"][]` - Returns the valid chart types for each groupBy
3. `showKey(show: Show): string` - Orders show values as in, out, net and joins with comma
4. `chartDataSet(accounts: Account[], transactions: OverviewTransaction[]): DataSet` - Builds the DataSet for charts

Let me write each function:

1. `allowedShows`:
   - "month": ["in"], ["out"], ["net"], ["in","out"], ["in","net"], ["out","net"], ["in","out","net"]
   - "category": [["out"]]
   - "merchant": [["in"], ["out"]]

2. `allowedChartTypes`:
   - "month": ["bar", "line"]
   - "category": ["bar"]
   - "merchant": ["bar"]

3. `showKey`:
   - Order: "in", "out", "net"
   - Join with ","
   - Does not change show

4. `chartDataSet`:
   - Returns { accounts, transactions, labels }
   - accounts and transactions are the given arrays (same reference)
   - labels is built from transactions where category is not null
   - Use Object.fromEntries to build labels
   - Each label entry: { [tx.id]: { category: tx.category, setBy: "user" } }

Let me implement them:

### Tool write_function

```
{"marker":"allowed-shows","code":"export function allowedShows(groupBy: GroupBy): Show[] {\n  if (groupBy === \"month\") {\n    return [\n      [\"in\"],\n      [\"out\"],\n      [\"net\"],\n      [\"in\", \"out\"],\n      [\"in\", \"net\"],\n      [\"out\", \"net\"],\n      [\"in\", \"out\", \"net\"],\n    ];\n  }\n  if (groupBy === \"category\") {\n    return [[\"out\"]];\n  }\n  // merchant\n  return [[\"in\"], [\"out\"]];\n}"}
```

→

```
OK: wrote 25 lines between the allowed-shows markers; still to write: allowed-chart-types, show-key, chart-data-set
```

### Tool write_function

```
{"marker":"allowed-chart-types","code":"export function allowedChartTypes(groupBy: GroupBy): ChartSpec[\"type\"][] {\n  if (groupBy === \"month\") {\n    return [\"bar\", \"line\"];\n  }\n  return [\"bar\"];\n}"}
```

→

```
OK: wrote 7 lines between the allowed-chart-types markers; still to write: show-key, chart-data-set
```

### Tool write_function

```
{"marker":"show-key","code":"export function showKey(show: Show): string {\n  const order: Show[number][] = [\"in\", \"out\", \"net\"];\n  const sorted = order.filter((s) => show.includes(s));\n  return sorted.join(\",\");\n}"}
```

→

```
OK: wrote 9 lines between the show-key markers; still to write: chart-data-set
```

### Tool write_function

```
{"marker":"chart-data-set","code":"export function chartDataSet(accounts: Account[], transactions: OverviewTransaction[]): DataSet {\n  const labelsEntries = transactions\n    .filter((tx) => tx.category !== null)\n    .map((tx) => [tx.id, { category: tx.category!, setBy: \"user\" as const }]);\n\n  return {\n    accounts,\n    transactions,\n    labels: Object.fromEntries(labelsEntries),\n  };\n}"}
```

→

```
OK: wrote 19 lines between the chart-data-set markers; all functions written
```

## Stopped: every marker written
