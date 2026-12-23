# implement schemas

target: packages/shared/src/schemas.ts
markers: check-chart-fields

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the context, including the `ChartShape` type, `chartFields` constant, and existing imports.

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
   10  
   11  export { CATEGORIES };
   12  
   13  /** The name of a category the user created, exactly as stored. */
   14  const customCategorySchema = z.string().refine((value) => normalizeCategoryName(value) === value);
   15  
   16  /**
   17   * A built-in category or the name of one of the user's own. Whether such a category exists is
   18   * checked where it is written, against categories.json.
   19   */
   20  export const categorySchema = z
   21    .string()
   22    .refine((value) => (CATEGORIES as readonly string[]).includes(value) || normalizeCategoryName(value) === value);
   23  export type Category = z.infer<typeof categorySchema>;
   24  
   25  /** categories.json: the user's own categories, in the order they were created. */
   26  export const categoriesSchema = z
   27    .array(customCategorySchema)
   28    .max(MAX_CUSTOM_CATEGORIES)
   29    .refine((names) => new Set(names.map((name) => name.toLowerCase())).size === names.length);
   30  
   31  const id = z.string().min(1);
   32  /** A safe integer number of cents. */
   33  const cents = z.int();
   34  /** A real calendar date, YYYY-MM-DD. */
   35  const date = z.iso.date();
   36  
   37  export const accountSchema = z.strictObject({
   38    id,
   39    name: z.string().min(1),
   40    institution: z.string().min(1),
   41    type: z.enum(["checking", "savings", "credit", "loan"]),
   42    balanceCents: cents,
   43    creditLimitCents: cents.min(0).nullable(),
   44  });
   45  export type Account = z.infer<typeof accountSchema>;
   46  
   47  export const liabilitySchema = z.strictObject({
   48    accountId: id,
   49    /** 22.99 means 22.99%. */
   50    aprPercent: z.number().min(0).nullable(),
   51    minimumPaymentCents: cents.min(0).nullable(),
   52    nextPaymentDueDate: date.nullable(),
   53  });
   54  export type Liability = z.infer<typeof liabilitySchema>;
   55  
   56  export const transactionSchema = z.strictObject({
   57    id,
   58    accountId: id,
   59    date,
   60    amountCents: cents,
   61    /** Raw bank text. */
   62    description: z.string(),
   63    merchant: z.string().min(1).nullable(),
   64    pending: z.boolean(),
   65    /** The pending record this one replaced. */
   66    pendingTransactionId: id.nullable(),
   67  });
   68  export type Transaction = z.infer<typeof transactionSchema>;
   69  
   70  export const labelSchema = z.strictObject({
   71    category: categorySchema,
   72    setBy: z.enum(["user", "agent"]),
   73  });
   74  export type Label = z.infer<typeof labelSchema>;
   75  
   76  export const accountsSchema = z
   77    .array(accountSchema)
   78    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   79  
   80  export const liabilitiesSchema = z
   81    .array(liabilitySchema)
   82    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   83  
   84  /** Transaction id to label. */
   85  export const labelsSchema = z.record(id, labelSchema);
   86  
   87  /** Merchant to category. */
   88  export const rulesSchema = z.record(z.string().min(1), categorySchema);
   89  
   90  /** An agent's suggested merchant rule, waiting in proposals/<uuid>.json for the user. */
   91  export const ruleProposalSchema = z.strictObject({
   92    kind: z.literal("rule"),
   93    merchant:
```

### Tool read_file

```
{"path":"packages/shared/src/chart-schema.test.ts"}
```

→

```
    1  // AC2: the chart spec's limits and rules, as a file and as the tool's input.
    2  import { describe, expect, it } from "vitest";
    3  import { chartIdInput, listChartsInput, saveChartInput } from "./agent-inputs.ts";
    4  import { chartSpecSchema } from "./schemas.ts";
    5  
    6  const SPEC = { title: "Dining", type: "bar", show: ["out"], groupBy: "month", months: 12 };
    7  const ID = "11111111-1111-4111-8111-111111111111";
    8  
    9  /** The paths of the issues, or [] when valid. */
   10  const paths = (value: unknown, schema: typeof chartSpecSchema | typeof saveChartInput = chartSpecSchema) => {
   11    const result = schema.safeParse(value);
   12    return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
   13  };
   14  
   15  describe.each([
   16    ["chartSpecSchema", chartSpecSchema],
   17    ["saveChartInput", saveChartInput],
   18  ] as const)("%s", (_name, schema) => {
   19    const check = (fields: Record<string, unknown>) => paths({ ...SPEC, ...fields }, schema);
   20  
   21    it("accepts each limit", () => {
   22      for (const fields of [
   23        {}, { title: "a" }, { title: "a".repeat(80) }, { months: 1 }, { months: 36 }, { type: "line" },
   24        { show: ["in", "out", "net"] }, { show: ["net"] }, { category: "dining" }, { category: "Kids" },
   25        { merchant: "m" }, { merchant: "m".repeat(240) },
   26        { category: "dining", merchant: "Shop", show: ["in", "net"] },
   27        { groupBy: "category" }, { groupBy: "merchant" }, { groupBy: "merchant", show: ["in"] },
   28        { groupBy: "category", category: "dining", merchant: "Shop" },
   29      ]) {
   30        expect(check(fields), JSON.stringify(fields)).toEqual([]);
   31      }
   32    });
   33  
   34    it.each<[Record<string, unknown>, string]>([
   35      [{ title: "" }, "title"],
   36      [{ title: "a".repeat(81) }, "title"],
   37      [{ title: " padded" }, "title"],
   38      [{ title: "two  spaces" }, "title"],
   39      [{ title: "line\nbreak" }, "title"],
   40      [{ title: "bidi\u202e" }, "title"],
   41      [{ title: "Card 1234567890123456" }, "title"],
   42      [{ type: "pie" }, "type"],
   43      [{ show: [] }, "show"],
   44      [{ show: ["in", "in"] }, "show"],
   45      [{ show: ["in", "out", "net", "in"] }, "show"],
   46      [{ show: ["total"] }, "show.0"],
   47      [{ groupBy: "account" }, "groupBy"],
   48      [{ months: 0 }, "months"],
   49      [{ months: 37 }, "months"],
   50      [{ months: 1.5 }, "months"],
   51      [{ category: "transfer" }, "category"],
   52      [{ category: "card_payment" }, "category"],
   53      [{ category: "loan_payment" }, "category"],
   54      [{ category: " spaced " }, "category"],
   55      [{ merchant: "" }, "merchant"],
   56      [{ merchant: "m".repeat(241) }, "merchant"],
   57      [{ merchant: "__proto__" }, "merchant"],
   58    ])("rejects %j", (fields, path) => {
   59      expect(check(fields)).toContain(path);
   60    });
   61  
   62    it.each<[Record<string, unknown>, string]>([
   63      [{ type: "line", groupBy: "category" }, "type"],
   64      [{ type: "line", groupBy: "merchant" }, "type"],
   65      [{ groupBy: "category", show: ["in"] }, "show"],
   66      [{ groupBy: "category", show: ["net"] }, "show"],
   67      [{ groupBy: "category", show: ["out", "in"] }, "show"],
   68      [{ groupBy: "merchant", show: ["net"] }, "show"],
   69      [{ groupBy: "merchant", show: ["in", "out"] }, "show"],
   70    ])("rejects the combination %j at its path", (fields, path) => {
   71      expect(check(fields)).toEqual([path]);
   72    });
   73  
   74    it("rejects unknown keys and missing fields", () => {
   75      expect(schema.safeParse({ ...SPEC, color: "red" }).success).toBe(false);
   76      for (const key of ["title", "type", "show", "groupBy"]) {
   77        const { [key as keyof typeof SPEC]: _gone, ...rest } = SPEC;
   78        expect(paths(re
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Let me implement the `checkChartFields` function based on the doc comment and tests:

1. `type "line"` with `groupBy` other than `"month"` → path `["type"]`
2. `groupBy "category"` with `show` other than exactly `["out"]` → path `["show"]`
3. `groupBy "merchant"` with `show` other than exactly `["in"]` or exactly `["out"]` → path `["show"]`

I need to write a helper to check if two arrays are exactly equal (same length, same elements).

Let me write the function:

```ts
export function checkChartFields(value: ChartShape, ctx: z.RefinementCtx): void {
  // type "line" with groupBy other than "month"
  if (value.type === "line" && value.groupBy !== "month") {
    ctx.addIssue({ code: "custom", path: ["type"], message: 'type "line" requires groupBy "month"' });
  }

  // groupBy "category" with show other than exactly ["out"]
  if (value.groupBy === "category") {
    const showMatch = value.show.length === 1 && value.show[0] === "out";
    if (!showMatch) {
      ctx.addIssue({ code: "custom", path: ["show"], message: 'groupBy "category" requires show exactly ["out"]' });
    }
  }

  // groupBy "merchant" with show other than exactly ["in"] or exactly ["out"]
  if (value.groupBy === "merchant") {
    const validShow =
      (value.show.length === 1 && value.show[0] === "in") ||
      (value.show.length === 1 && value.show[0] === "out");
    if (!validShow) {
      ctx.addIssue({ code: "custom", path: ["show"], message: 'groupBy "merchant" requires show exactly ["in"] or exactly ["out"]' });
    }
  }
}
```

Wait, let me check the test cases more carefully:

From the "rejects the combination" tests:
- `{ type: "line", groupBy: "category" }` → "type" ✓
- `{ type: "line", groupBy: "merchant" }` → "type" ✓
- `{ groupBy: "category", show: ["in"] }` → "show" ✓
- `{ groupBy: "category", show: ["net"] }` → "show" ✓
- `{ groupBy: "category", show: ["out", "in"] }` → "show" ✓
- `{ groupBy: "merchant", show: ["net"] }` → "show" ✓
- `{ groupBy: "merchant", show: ["in", "out"] }` → "show" ✓

And from "accepts each limit":
- `{ type: "line" }` → valid (groupBy defaults to "month" presumably? Wait, no - looking at SPEC, it has groupBy: "month" by default)
- `{ groupBy: "category" }` → valid (show defaults to ["out"] presumably)
- `{ groupBy: "merchant" }` → valid (show defaults to ["in"] presumably)
- `{ groupBy: "merchant", show: ["in"] }` → valid ✓
- `{ groupBy: "category", category: "dining", merchant: "Shop" }` → valid

Wait, looking at the test more carefully:
```js
const SPEC = { title: "Dining", type: "bar", show: ["out"], groupBy: "month", months: 12 };
const check = (fields: Record<string, unknown>) => paths({ ...SPEC, ...fields }, schema);
```

So SPEC has `type: "bar"`, `show: ["out"]`, `groupBy: "month"`. When we spread fields over it:
- `{ type: "line" }` → `{ title: "Dining", type: "line", show: ["out"], groupBy: "month", months: 12 }` → valid because groupBy is "month" ✓
- `{ groupBy: "category" }` → `{ title: "Dining", type: "bar", show: ["out"], groupBy: "category", months: 12 }` → valid because show is ["out"] ✓
- `{ groupBy: "merchant" }` → `{ title: "Dining", type: "bar", show: ["out"], groupBy: "merchant", months: 12 }` → valid because show is ["out"] ✓
- `{ groupBy: "merchant", show: ["in"] }` → valid ✓
- `{ groupBy: "category", category: "dining", merchant: "Shop" }` → valid ✓

And for the rejection tests:
- `{ type: "line", groupBy: "category" }` → `{ title: "Dining", type: "line", show: ["out"], groupBy: "category", months: 12 }` → type is "line" but groupBy is "category" (not "month") → issue at "type" ✓
- `{ type: "line", groupBy: "merchant" }` → type is "line" but groupBy is "merchant" → issue at "type" ✓
- `{ groupBy: "category", show: ["in"] }` → groupBy is "category" but show is ["in"] (not ["out"]) → issue at "show" ✓
- etc.

My implementation looks correct. Let me refine the messages to be descriptive.

Actually, let me re-read the doc comment to see what messages should say: "Each message says the rule in words."

Let me write clear messages:
- For type "line" with groupBy other than "month": `'"line" type requires groupBy "month"'`
- For groupBy "category" with show other than exactly ["out"]: `'"category" groupBy requires show exactly ["out"]'`
- For groupBy "merchant" with show other than exactly ["in"] or exactly ["out"]: `'"merchant" groupBy requires show exactly ["in"] or exactly ["out"]'`

This seems reasonable. Let me write the final implementation.

### Tool write_function

```
{"marker":"check-chart-fields","code":"export function checkChartFields(value: ChartShape, ctx: z.RefinementCtx): void {\n  // type \"line\" requires groupBy \"month\"\n  if (value.type === \"line\" && value.groupBy !== \"month\") {\n    ctx.addIssue({ code: \"custom\", path: [\"type\"], message: '\"line\" type requires groupBy \"month\"' });\n  }\n\n  // groupBy \"category\" requires show exactly [\"out\"]\n  if (value.groupBy === \"category\") {\n    const valid = value.show.length === 1 && value.show[0] === \"out\";\n    if (!valid) {\n      ctx.addIssue({ code: \"custom\", path: [\"show\"], message: '\"category\" groupBy requires show exactly [\"out\"]' });\n    }\n  }\n\n  // groupBy \"merchant\" requires show exactly [\"in\"] or exactly [\"out\"]\n  if (value.groupBy === \"merchant\") {\n    const valid =\n      (value.show.length === 1 && value.show[0] === \"in\") ||\n      (value.show.length === 1 && value.show[0] === \"out\");\n    if (!valid) {\n      ctx.addIssue({ code: \"custom\", path: [\"show\"], message: '\"merchant\" groupBy requires show exactly [\"in\"] or exactly [\"out\"]' });\n    }\n  }\n}"}
```

→

```
OK: wrote 33 lines between the check-chart-fields markers; all functions written
```

## Stopped: every marker written
