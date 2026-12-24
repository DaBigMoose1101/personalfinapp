# implement schemas.ts

target: packages/shared/src/schemas.ts
markers: check-metric-fields

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the context, including the existing stub and any imports or helpers available.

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

### Tool read_file

```
{"path":"packages/shared/src/metric-schema.test.ts"}
```

→

```
    1  // Spec 015, AC2: the definition, the tool inputs and the proposal kind.
    2  import { describe, expect, it } from "vitest";
    3  import { addMetricInput, metricIdInput, metricsInput, proposeMetricInput } from "./agent-inputs.ts";
    4  import { metricSpecSchema, proposalSchema, type MetricSpec } from "./schemas.ts";
    5  
    6  const base: MetricSpec = { name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true };
    7  const ratio = { ...base, operation: "ratio" as const, ratioTo: "in" as const };
    8  
    9  const paths = (value: unknown, schema: typeof metricSpecSchema | typeof proposeMetricInput = metricSpecSchema) => {
   10    const result = schema.safeParse(value);
   11    return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
   12  };
   13  
   14  describe("metricSpecSchema", () => {
   15    it("accepts every limit and refuses what is past it", () => {
   16      for (const fields of [
   17        { name: "a" }, { name: "a".repeat(60) }, { months: 1 }, { months: 36 }, { fullMonths: false },
   18        { category: "dining" }, { category: "Kids" }, { merchant: "m".repeat(240) },
   19      ]) {
   20        expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual([]);
   21      }
   22      for (const [key, value] of [
   23        ["name", ""], ["name", "a".repeat(61)], ["name", "acct 1234567890123456"], ["name", " padded "],
   24        ["operation", "max"], ["of", "both"], ["groupBy", "day"], ["ratioTo", "net"], ["months", 0], ["months", 37],
   25        ["months", 1.5], ["months", "3"], ["fullMonths", "yes"], ["category", "transfer"], ["category", "card_payment"],
   26        ["category", "loan_payment"], ["merchant", ""], ["merchant", "m".repeat(241)], ["merchant", "__proto__"],
   27      ] as [string, unknown][]) {
   28        expect(paths({ ...base, [key]: value }), `${key} ${String(value)}`).toEqual([key]);
   29      }
   30    });
   31  
   32    it("requires every field and refuses unknown keys", () => {
   33      expect(paths(base)).toEqual([]);
   34      for (const key of Object.keys(base)) {
   35        expect(paths({ ...base, [key]: undefined }), key).toEqual([key]);
   36      }
   37      for (const extra of ["formula", "expression", "accountId"]) {
   38        expect(metricSpecSchema.safeParse({ ...base, [extra]: "1+1" }).success, extra).toBe(false);
   39      }
   40    });
   41  
   42    it("needs ratioTo for a ratio and refuses it elsewhere", () => {
   43      expect(paths(ratio)).toEqual([]);
   44      expect(paths({ ...base, operation: "ratio" })).toEqual(["ratioTo"]);
   45      for (const operation of ["sum", "average", "count", "change"]) {
   46        expect(paths({ ...base, operation, ratioTo: "in" }), operation).toEqual(["ratioTo"]);
   47      }
   48    });
   49  
   50    it("allows only the groupings of the operation and value", () => {
   51      for (const fields of [
   52        { groupBy: "month" }, { groupBy: "category" }, { groupBy: "merchant" }, { of: "in", groupBy: "merchant" },
   53        { operation: "average", groupBy: "category" }, { of: "net", groupBy: "month" }, { operation: "change", groupBy: "merchant" },
   54      ]) {
   55        expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual([]);
   56      }
   57      for (const fields of [
   58        { operation: "average", groupBy: "month" }, { operation: "change", groupBy: "month" },
   59        { of: "in", groupBy: "category" }, { of: "net", groupBy: "category" }, { of: "net", groupBy: "merchant" },
   60      ]) {
   61        expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual(["groupBy"]);
   62      }
   63    });
   64  });
   65  
   66  describe("inputs", () => {
   67    it("fills the defaults of a suggestion and applies the cross-field rules", () => {
   68      expect(proposeMetricInput.parse({ name: "A", operation: "sum", of: "out" })).toEqual({
   69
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

## Turn 2 (tool_calls)

### Thinking

Now I have all the context I need. Let me analyze the requirements:

1. The function `checkMetricFields` needs to validate three rules:
   - operation "ratio" without ratioTo: path ["ratioTo"]
   - any other operation with ratioTo given (not undefined): path ["ratioTo"]
   - groupBy not in allowedGroupings(value.operation, value.of): path ["groupBy"]

2. Looking at the tests:
   - Test "needs ratioTo for a ratio and refuses it elsewhere": 
     - `ratio` (operation "ratio", ratioTo "in") should pass
     - `{ ...base, operation: "ratio" }` (no ratioTo) should fail with ["ratioTo"]
     - For operations ["sum", "average", "count", "change"] with ratioTo "in", should fail with ["ratioTo"]
   
   - Test "allows only the groupings of the operation and value":
     - Various valid combinations pass
     - Invalid combinations fail with ["groupBy"]

3. The `allowedGroupings` function from metrics.ts returns an array of allowed groupBy values for a given operation and of combination.

Let me write the implementation:

```typescript
export function checkMetricFields(value: MetricShape, ctx: z.RefinementCtx): void {
  // Rule 1: operation "ratio" requires ratioTo
  if (value.operation === "ratio" && value.ratioTo === undefined) {
    ctx.addIssue({ code: "custom", path: ["ratioTo"], message: '"ratio" operation requires ratioTo' });
  }
  
  // Rule 2: any other operation must not have ratioTo
  if (value.operation !== "ratio" && value.ratioTo !== undefined) {
    ctx.addIssue({ code: "custom", path: ["ratioTo"], message: 'ratioTo is only allowed for "ratio" operation' });
  }
  
  // Rule 3: groupBy must be in allowedGroupings
  const allowed = allowedGroupings(value.operation, value.of);
  if (!allowed.includes(value.groupBy)) {
    ctx.addIssue({ code: "custom", path: ["groupBy"], message: `groupBy "${value.groupBy}" is not allowed for operation "${value.operation}" and of "${value.of}"` });
  }
}
```

Wait, let me check the test messages more carefully. The doc comment says "Each message says the rule in words." Let me look at what the tests expect... The tests only check the paths, not the messages. So I need to make sure the paths are correct, but the messages can be any descriptive text.

Looking at the test for groupBy more carefully:
- `{ operation: "average", groupBy: "month" }` should fail
- `{ operation: "change", groupBy: "month" }` should fail
- `{ of: "in", groupBy: "category" }` should fail
- `{ of: "net", groupBy: "category" }` should fail
- `{ of: "net", groupBy: "merchant" }` should fail

Let me verify with allowedGroupings:
- For operation "average": allowed = ["none"] (since operation is "average", no "month"; of is "out" by default, so "category" and "merchant" are added)
  - Wait, base has of: "out", so for operation "average" with of "out": allowed = ["none", "category", "merchant"]
  - So groupBy "month" is not allowed - correct!

- For operation "change": allowed = ["none"] (since operation is "change", no "month"; of is "out" by default, so "category" and "merchant" are added)
  - Wait, same as above: allowed = ["none", "category", "merchant"]
  - So groupBy "month" is not allowed - correct!

- For of "in" with base operation "sum": allowed = ["none", "month", "merchant"] (of is "in", so "category" not added, "merchant" added)
  - So groupBy "category" is not allowed - correct!

- For of "net" with base operation "sum": allowed = ["none", "month"] (of is "net", so neither "category" nor "merchant" added)
  - So groupBy "category" and "merchant" are not allowed - correct!

The logic looks right. Let me write the function.

### Tool write_function

```
{"marker":"check-metric-fields","code":"// FACTORY:BEGIN check-metric-fields\n/**\n * The rules between a metric's fields, for superRefine. Adds one issue per broken rule with\n * ctx.addIssue({ code: \"custom\", path: [...], message }), and never throws:\n * - operation \"ratio\" without ratioTo: path [\"ratioTo\"];\n * - any other operation with ratioTo given (not undefined): path [\"ratioTo\"];\n * - groupBy not in allowedGroupings(value.operation, value.of): path [\"groupBy\"].\n * Each message says the rule in words.\n */\nexport function checkMetricFields(value: MetricShape, ctx: z.RefinementCtx): void {\n  // Rule 1: \"ratio\" operation requires ratioTo\n  if (value.operation === \"ratio\" && value.ratioTo === undefined) {\n    ctx.addIssue({ code: \"custom\", path: [\"ratioTo\"], message: '\"ratio\" operation requires ratioTo' });\n  }\n\n  // Rule 2: non-\"ratio\" operations must not have ratioTo\n  if (value.operation !== \"ratio\" && value.ratioTo !== undefined) {\n    ctx.addIssue({ code: \"custom\", path: [\"ratioTo\"], message: 'ratioTo is only allowed for \"ratio\" operation' });\n  }\n\n  // Rule 3: groupBy must be in the allowed groupings for this operation and of\n  const allowed = allowedGroupings(value.operation, value.of);\n  if (!allowed.includes(value.groupBy)) {\n    ctx.addIssue({ code: \"custom\", path: [\"groupBy\"], message: `groupBy \"${value.groupBy}\" is not allowed for operation \"${value.operation}\" and of \"${value.of}\"` });\n  }\n}\n// FACTORY:END check-metric-fields"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code.

### Tool write_function

```
{"code":"/**\n * The rules between a metric's fields, for superRefine. Adds one issue per broken rule with\n * ctx.addIssue({ code: \"custom\", path: [...], message }), and never throws:\n * - operation \"ratio\" without ratioTo: path [\"ratioTo\"];\n * - any other operation with ratioTo given (not undefined): path [\"ratioTo\"];\n * - groupBy not in allowedGroupings(value.operation, value.of): path [\"groupBy\"].\n * Each message says the rule in words.\n */\nexport function checkMetricFields(value: MetricShape, ctx: z.RefinementCtx): void {\n  // Rule 1: \"ratio\" operation requires ratioTo\n  if (value.operation === \"ratio\" && value.ratioTo === undefined) {\n    ctx.addIssue({ code: \"custom\", path: [\"ratioTo\"], message: '\"ratio\" operation requires ratioTo' });\n  }\n\n  // Rule 2: non-\"ratio\" operations must not have ratioTo\n  if (value.operation !== \"ratio\" && value.ratioTo !== undefined) {\n    ctx.addIssue({ code: \"custom\", path: [\"ratioTo\"], message: 'ratioTo is only allowed for \"ratio\" operation' });\n  }\n\n  // Rule 3: groupBy must be in the allowed groupings for this operation and of\n  const allowed = allowedGroupings(value.operation, value.of);\n  if (!allowed.includes(value.groupBy)) {\n    ctx.addIssue({ code: \"custom\", path: [\"groupBy\"], message: `groupBy \"${value.groupBy}\" is not allowed for operation \"${value.operation}\" and of \"${value.of}\"` });\n  }\n}","marker":"check-metric-fields"}
```

→

```
OK: wrote 25 lines between the check-metric-fields markers; all functions written
```

## Stopped: every marker written
