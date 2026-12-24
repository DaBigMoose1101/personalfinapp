# implement change-api.ts

target: packages/server/src/change-api.ts
markers: apply-metric-change

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/server/src/change-api.ts`
2. Marker: `apply-metric-change`
3. I need to implement the `applyMetricChange` function based on the doc comment.

The function needs to:
1. Return null for any path other than the five metric routes
2. For each metric route, validate the input using the schema's safeParse
3. If validation fails, return invalidReply(result.error)
4. If validation succeeds, call the appropriate function from metrics.ts
5. Return 200 with JSON.stringify of the result (for agent path) or JSON.stringify of await readOverview(dir) (for others)

Let me first read the file to understand the existing structure and imports.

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
   10    labelTransactionsInput,
   11    proposalIdInput,
   12    proposeBudgetInput,
   13    proposeGoalInput,
   14    proposeRuleInput,
   15    removeBudgetInput,
   16    removeGoalInput,
   17    removeRuleInput,
   18    saveChartInput,
   19    setDebtTermsInput,
   20    setExtraPaymentInput,
   21    setLabelInput,
   22  } from "@finapp/shared/agent-inputs";
   23  import { removeChart, saveChart } from "./charts.ts";
   24  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   25  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   26  import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
   27  import { readOverview } from "./overview.ts";
   28  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   29  
   30  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   31  
   32  /** The only paths that accept POST (and only POST). */
   33  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   34    "/api/agent/label-transactions",
   35    "/api/agent/propose-rule",
   36    "/api/agent/save-chart",
   37    "/api/agent/remove-chart",
   38    "/api/label",
   39    "/api/categories/add",
   40    "/api/rules/approve",
   41    "/api/rules/reject",
   42    "/api/rules/remove",
   43    "/api/charts/remove",
   44    "/api/agent/propose-budget",
   45    "/api/agent/propose-goal",
   46    "/api/budgets/approve",
   47    "/api/goals/approve",
   48    "/api/plans/reject",
   49    "/api/budgets/remove",
   50    "/api/goals/remove",
   51    "/api/debts/extra",
   52    "/api/debts/terms",
   53    "/api/agent/propose-metric",
   54    "/api/metrics/add",
   55    "/api/metrics/approve",
   56    "/api/metrics/reject",
   57    "/api/metrics/remove",
   58  ]);
   59  
   60  /**
   61   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   62   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   63   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   64   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   65   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   66   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   67   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   68   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   69   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   70   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   71   * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
   72   * caught here; applyChange handles them.
   73   */
   74  async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
   75    if (path === "/api/agent/propose-budget") {
   76      const result = proposeBudgetInput.safeParse(data);
   77      if (!result.success) return invalidReply(result.error);
   78      const reply = await proposeBudget(dir, result.data);
   79      return { status: 200, body: JSON.stringify(reply) };
   80    }
   81    if (path === "/api/agent/propose-goal") {
   82      const result = proposeGoalInput.safeParse(data);
   83      if (!result.success) return invalidReply(result.error);
   84      const reply = await proposeGoal(dir, result.dat
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the pattern. Looking at the doc comment and the existing implementations:

1. `/api/agent/propose-metric` - uses `proposeMetricInput`, calls `proposeMetric(dir, result.data)`, returns JSON.stringify of the result
2. `/api/metrics/add` - uses `addMetricInput`, calls `addMetric(dir, result.data)`, returns JSON.stringify of await readOverview(dir)
3. `/api/metrics/approve` - uses `proposalIdInput`, calls `approveMetric(dir, result.data.id)`, returns JSON.stringify of await readOverview(dir)
4. `/api/metrics/reject` - uses `proposalIdInput`, calls `rejectMetric(dir, result.data.id)`, returns JSON.stringify of await readOverview(dir)
5. `/api/metrics/remove` - uses `metricIdInput`, calls `removeMetric(dir, result.data.id)`, returns JSON.stringify of await readOverview(dir)

The imports are already at the top of the file (line 26 shows the metrics imports, and line 27 shows readOverview). The schemas are imported from `@finapp/shared/agent-inputs` (lines 4-6, 11).

Let me write the implementation following the same pattern as applyPlanChange and applyDebtChange.

### Tool write_function

```
{"marker":"apply-metric-change","code":"// FACTORY:BEGIN apply-metric-change\n/**\n * The five metric routes. `data` is the parsed JSON body. Resolves to null for any other path.\n * Else the path's schema safeParse fails: return invalidReply(result.error). Then:\n *     /api/agent/propose-metric  proposeMetricInput  proposeMetric(dir, result.data)\n *     /api/metrics/add           addMetricInput      addMetric(dir, result.data)\n *     /api/metrics/approve       proposalIdInput     approveMetric(dir, result.data.id)\n *     /api/metrics/reject        proposalIdInput     rejectMetric(dir, result.data.id)\n *     /api/metrics/remove        metricIdInput       removeMetric(dir, result.data.id)\n * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the\n * others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not caught\n * here; applyChange handles them.\n */\nasync function applyMetricChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/propose-metric\") {\n    const result = proposeMetricInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeMetric(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/metrics/add\") {\n    const result = addMetricInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await addMetric(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/approve\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/reject\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await rejectMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/remove\") {\n    const result = metricIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}\n// FACTORY:END apply-metric-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I'm writing. Let me write the function without those lines.

### Tool write_function

```
{"marker":"apply-metric-change","code":"/**\n * The five metric routes. `data` is the parsed JSON body. Resolves to null for any other path.\n * Else the path's schema safeParse fails: return invalidReply(result.error). Then:\n *     /api/agent/propose-metric  proposeMetricInput  proposeMetric(dir, result.data)\n *     /api/metrics/add           addMetricInput      addMetric(dir, result.data)\n *     /api/metrics/approve       proposalIdInput     approveMetric(dir, result.data.id)\n *     /api/metrics/reject        proposalIdInput     rejectMetric(dir, result.data.id)\n *     /api/metrics/remove        metricIdInput       removeMetric(dir, result.data.id)\n * Success is 200: for the agent path the body is JSON.stringify of the function's result, for the\n * others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not caught\n * here; applyChange handles them.\n */\nasync function applyMetricChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/propose-metric\") {\n    const result = proposeMetricInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeMetric(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/metrics/add\") {\n    const result = addMetricInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await addMetric(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/approve\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/reject\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await rejectMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/metrics/remove\") {\n    const result = metricIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeMetric(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 49 lines between the apply-metric-change markers; all functions written
```

## Stopped: every marker written
