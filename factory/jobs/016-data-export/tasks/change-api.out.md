# implement change-api

target: packages/server/src/change-api.ts
markers: apply-export-change

## Turn 1 (tool_calls)

### Thinking

Let me understand the task:

1. I need to implement the `applyExportChange` function in `packages/server/src/change-api.ts`
2. The function should:
   - Return `null` for any path other than "/api/agent/export-data"
   - For "/api/agent/export-data", parse the input using `exportInput.safeParse(data)`
   - If parsing fails, return `invalidReply(error)`
   - If parsing succeeds, save the export using `saveExport(dir, input)` and return `{ status: 200, body: JSON.stringify(await saveExport(dir, input)) }`

Let me first read the relevant files to understand the patterns and types.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's seven changes and the dashboard's seventeen.
    2  import {
    3    addCategoryInput,
    4    addMetricInput,
    5    metricIdInput,
    6    proposeMetricInput,
    7    approveBudgetInput,
    8    approveGoalInput,
    9    chartIdInput,
   10    exportInput,
   11    labelTransactionsInput,
   12    proposalIdInput,
   13    proposeBudgetInput,
   14    proposeGoalInput,
   15    proposeRuleInput,
   16    removeBudgetInput,
   17    removeGoalInput,
   18    removeRuleInput,
   19    saveChartInput,
   20    setDebtTermsInput,
   21    setExtraPaymentInput,
   22    setLabelInput,
   23  } from "@finapp/shared/agent-inputs";
   24  import { removeChart, saveChart } from "./charts.ts";
   25  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   26  import { saveExport } from "./exports.ts";
   27  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   28  import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
   29  import { readOverview } from "./overview.ts";
   30  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   31  
   32  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   33  
   34  /** The only paths that accept POST (and only POST). */
   35  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   36    "/api/agent/label-transactions",
   37    "/api/agent/propose-rule",
   38    "/api/agent/save-chart",
   39    "/api/agent/remove-chart",
   40    "/api/label",
   41    "/api/categories/add",
   42    "/api/rules/approve",
   43    "/api/rules/reject",
   44    "/api/rules/remove",
   45    "/api/charts/remove",
   46    "/api/agent/propose-budget",
   47    "/api/agent/propose-goal",
   48    "/api/budgets/approve",
   49    "/api/goals/approve",
   50    "/api/plans/reject",
   51    "/api/budgets/remove",
   52    "/api/goals/remove",
   53    "/api/debts/extra",
   54    "/api/debts/terms",
   55    "/api/agent/propose-metric",
   56    "/api/agent/export-data",
   57    "/api/metrics/add",
   58    "/api/metrics/approve",
   59    "/api/metrics/reject",
   60    "/api/metrics/remove",
   61  ]);
   62  
   63  /**
   64   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   65   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   66   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   67   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   68   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   69   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   70   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   71   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   72   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   73   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   74   * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
   75   * caught here; applyChange handles them.
   76   */
   77  async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
   78    if (path === "/api/agent/propose-budget") {
   79      const result = proposeBudgetInput.safeParse(data);
   80      if (!result.success) return invalidReply(result.error);
   81      const reply = await proposeBudget(dir, result.data);
   82      return { status: 200, body: JSON.stringify(reply) };
   83    }
   84    if (path === "/api/agent/propose-goal") {
   85      const result = proposeGoalInput.safeParse(data);
   86      if (!re
```

### Tool read_file

```
{"path":"packages/shared/src/agent-inputs.ts","start_line":1}
```

→

```
    1  // The inputs of the tools and of the dashboard's changes. The MCP server and the local server
    2  // check the tools' inputs with the same schemas.
    3  import { z } from "zod";
    4  import { MAX_CHAT_TEXT } from "./chat.ts";
    5  import { EXPORT_DATA_SETS, EXPORT_FORMATS } from "./export.ts";
    6  import { parseDollars, parseDollarsOrZero, parsePercent } from "./money.ts";
    7  import { budgetCategorySchema, categorySchema, chartFields, checkChartFields, checkMetricFields, goalNameSchema, metricFields, metricSpecSchema } from "./schemas.ts";
    8  
    9  const date = z.iso.date();
   10  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
   11  
   12  const fromNotAfterTo = (value: { from?: string; to?: string }) =>
   13    value.from === undefined || value.to === undefined || value.from <= value.to;
   14  const FROM_AFTER_TO = { path: ["from"], message: "from must not be later than to" };
   15  
   16  export const accountsInput = z.strictObject({});
   17  
   18  export const transactionsInput = z
   19    .strictObject({
   20      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   21      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   22      accountId: z.string().min(1).max(200).optional().describe("An account id from get_accounts"),
   23      category: z.union([z.literal("unlabeled"), categorySchema]).optional().describe('A category name from get_categories, or "unlabeled"'),
   24      search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
   25      limit: z.int().min(1).max(100).default(25),
   26      offset: z.int().min(0).max(1_000_000).default(0),
   27    })
   28    .refine(fromNotAfterTo, FROM_AFTER_TO);
   29  
   30  export const categoriesInput = z.strictObject({
   31    merchant: z.string().min(1).max(240).optional().describe("Only the user's choices for this merchant, copied exactly"),
   32  });
   33  
   34  export const cashFlowInput = z.strictObject({
   35    toMonth: month.optional().describe("Newest month to include, YYYY-MM"),
   36    months: z.int().min(1).max(36).default(12),
   37  });
   38  
   39  export const moneyFlowInput = z
   40    .strictObject({
   41      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   42      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   43      groupBy: z.enum(["category", "merchant"]).default("category").describe("How to group money going out"),
   44      limit: z.int().min(1).max(100).default(20).describe("Most groups to list on each side"),
   45    })
   46    .refine(fromNotAfterTo, FROM_AFTER_TO);
   47  
   48  /** A name that can't be used as an object key without surprises. */
   49  const notProto = (value: string) => value !== "__proto__";
   50  const transactionId = z.string().min(1).max(200).refine(notProto).describe("A transaction id from list_transactions");
   51  const merchant = z.string().min(1).max(240).refine(notProto).describe("A merchant, copied exactly from list_transactions");
   52  const oneLabel = z.strictObject({ transactionId, category: categorySchema });
   53  
   54  export const labelTransactionsInput = z.strictObject({
   55    labels: z
   56      .array(oneLabel)
   57      .min(1)
   58      .max(100)
   59      .refine((items) => new Set(items.map((item) => item.transactionId)).size === items.length, {
   60        message: "Each transactionId may appear only once",
   61      }),
   62  });
   63  export const proposeRuleInput = z.strictObject({ merchant, category: categorySchema });
   64  export const setLabelInput = oneLabel;
   65  /** The name is checked further by addCategory, which can say what is wrong with it. */
   66  export const addCategoryInput = z.strictObject({ name: z.string().min(1).max(200) });
   67  export const proposalIdInput = z.strictObject({ id: z.uuid() });
   68  export const removeRuleInput = z.strictObject({ merchant 
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture. Looking at the pattern from other functions like `applyPlanChange`, `applyDebtChange`, and `applyMetricChange`, I need to implement `applyExportChange` similarly.

The function should:
1. Check if path is "/api/agent/export-data"
2. If not, return null
3. If yes, parse data with `exportInput.safeParse(data)`
4. If parsing fails, return `invalidReply(result.error)`
5. If parsing succeeds, call `saveExport(dir, result.data)` and return `{ status: 200, body: JSON.stringify(await saveExport(dir, result.data)) }`

Let me write the implementation:

```typescript
async function applyExportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/agent/export-data") {
    const result = exportInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    return { status: 200, body: JSON.stringify(await saveExport(dir, result.data)) };
  }
  return null;
}
```

This follows the same pattern as the other functions. Let me verify:
- `exportInput` is already imported (line 10)
- `saveExport` is already imported (line 26)
- `invalidReply` is defined in the same file (line 217)
- The signature matches exactly

Now let me write the function.

### Tool write_function

```
{"marker":"apply-export-change","code":"// FACTORY:BEGIN apply-export-change\n/**\n * The export route. `data` is the parsed JSON body. Resolves to null for any path other than\n * \"/api/agent/export-data\". Else: exportInput.safeParse(data) fails: invalidReply(error). Then\n * { status: 200, body: JSON.stringify(await saveExport(dir, input)) }. Errors (ChangeError\n * included) are not caught here; applyChange handles them.\n */\nasync function applyExportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/export-data\") {\n    const result = exportInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    return { status: 200, body: JSON.stringify(await saveExport(dir, result.data)) };\n  }\n  return null;\n}\n// FACTORY:END apply-export-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write just the function body without those markers.

### Tool write_function

```
{"marker":"apply-export-change","code":"/**\n * The export route. `data` is the parsed JSON body. Resolves to null for any path other than\n * \"/api/agent/export-data\". Else: exportInput.safeParse(data) fails: invalidReply(error). Then\n * { status: 200, body: JSON.stringify(await saveExport(dir, input)) }. Errors (ChangeError\n * included) are not caught here; applyChange handles them.\n */\nasync function applyExportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/export-data\") {\n    const result = exportInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    return { status: 200, body: JSON.stringify(await saveExport(dir, result.data)) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 14 lines between the apply-export-change markers; all functions written
```

## Stopped: every marker written
