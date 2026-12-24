# implement change-api

target: packages/server/src/change-api.ts
markers: apply-debt-change

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/server/src/change-api.ts`
2. Marker: `apply-debt-change`
3. I need to implement the `applyDebtChange` function

From the doc comment, the function should:
1. Check if the path is `/api/debts/extra` or `/api/debts/terms`, otherwise return null
2. For `/api/debts/extra`: use `setExtraPaymentInput` schema, call `setExtraPayment(dir, result.data)`
3. For `/api/debts/terms`: use `setDebtTermsInput` schema, call `setDebtTerms(dir, result.data)`
4. If schema validation fails: return `invalidReply(result.error)`
5. Success returns `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`
6. Errors (including ChangeError) are not caught here

Let me look at the file to understand the existing patterns and imports.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's six changes and the dashboard's thirteen.
    2  import {
    3    addCategoryInput,
    4    approveBudgetInput,
    5    approveGoalInput,
    6    chartIdInput,
    7    labelTransactionsInput,
    8    proposalIdInput,
    9    proposeBudgetInput,
   10    proposeGoalInput,
   11    proposeRuleInput,
   12    removeBudgetInput,
   13    removeGoalInput,
   14    removeRuleInput,
   15    saveChartInput,
   16    setDebtTermsInput,
   17    setExtraPaymentInput,
   18    setLabelInput,
   19  } from "@finapp/shared/agent-inputs";
   20  import { removeChart, saveChart } from "./charts.ts";
   21  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   22  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   23  import { readOverview } from "./overview.ts";
   24  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   25  
   26  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   27  
   28  /** The only paths that accept POST (and only POST). */
   29  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   30    "/api/agent/label-transactions",
   31    "/api/agent/propose-rule",
   32    "/api/agent/save-chart",
   33    "/api/agent/remove-chart",
   34    "/api/label",
   35    "/api/categories/add",
   36    "/api/rules/approve",
   37    "/api/rules/reject",
   38    "/api/rules/remove",
   39    "/api/charts/remove",
   40    "/api/agent/propose-budget",
   41    "/api/agent/propose-goal",
   42    "/api/budgets/approve",
   43    "/api/goals/approve",
   44    "/api/plans/reject",
   45    "/api/budgets/remove",
   46    "/api/goals/remove",
   47    "/api/debts/extra",
   48    "/api/debts/terms",
   49  ]);
   50  
   51  /**
   52   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   53   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   54   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   55   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   56   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   57   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   58   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   59   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   60   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   61   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   62   * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
   63   * caught here; applyChange handles them.
   64   */
   65  async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
   66    if (path === "/api/agent/propose-budget") {
   67      const result = proposeBudgetInput.safeParse(data);
   68      if (!result.success) return invalidReply(result.error);
   69      const reply = await proposeBudget(dir, result.data);
   70      return { status: 200, body: JSON.stringify(reply) };
   71    }
   72    if (path === "/api/agent/propose-goal") {
   73      const result = proposeGoalInput.safeParse(data);
   74      if (!result.success) return invalidReply(result.error);
   75      const reply = await proposeGoal(dir, result.data);
   76      return { status: 200, body: JSON.stringify(reply) };
   77    }
   78    if (path === "/api/budgets/approve") {
   79      const result = approveBudgetInput.safeParse(data);
   80      if (!result.success) return invalidReply(result.error);
   81      await approveBudget(dir, result.data);
   82      const overview = await readOverview
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the pattern. Looking at the `applyPlanChange` function, I can see the pattern:

1. Check if path matches one of the expected paths
2. If it does, use the corresponding schema's `safeParse` method
3. If validation fails, return `invalidReply(result.error)`
4. Call the corresponding function with `dir` and `result.data`
5. Return the appropriate reply

For `applyDebtChange`, the doc comment says:
- `/api/debts/extra` uses `setExtraPaymentInput` schema and calls `setExtraPayment(dir, result.data)`
- `/api/debts/terms` uses `setDebtTermsInput` schema and calls `setDebtTerms(dir, result.data)`
- Success is `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`

Both return `readOverview(dir)` on success, not the function's result.

Let me write the implementation:

```ts
async function applyDebtChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  if (path === "/api/debts/extra") {
    const result = setExtraPaymentInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await setExtraPayment(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  if (path === "/api/debts/terms") {
    const result = setDebtTermsInput.safeParse(data);
    if (!result.success) return invalidReply(result.error);
    await setDebtTerms(dir, result.data);
    const overview = await readOverview(dir);
    return { status: 200, body: JSON.stringify(overview) };
  }
  return null;
}
```

This follows the same pattern as `applyPlanChange` and matches the doc comment.

### Tool write_function

```
{"marker":"apply-debt-change","code":"// FACTORY:BEGIN apply-debt-change\n/**\n * The two debt payoff routes. `data` is the parsed JSON body. Resolves to null for any other\n * path. Else the path's schema safeParse fails: return invalidReply(result.error). Then:\n *     /api/debts/extra  setExtraPaymentInput  setExtraPayment(dir, result.data)\n *     /api/debts/terms  setDebtTermsInput     setDebtTerms(dir, result.data)\n * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError\n * included) are not caught here; applyChange handles them.\n */\nasync function applyDebtChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/debts/extra\") {\n    const result = setExtraPaymentInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await setExtraPayment(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/debts/terms\") {\n    const result = setDebtTermsInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await setDebtTerms(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}\n// FACTORY:END apply-debt-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

The factory marker lines should not be included in the code. Let me write the function without them.

### Tool write_function

```
{"marker":"apply-debt-change","code":"/**\n * The two debt payoff routes. `data` is the parsed JSON body. Resolves to null for any other\n * path. Else the path's schema safeParse fails: return invalidReply(result.error). Then:\n *     /api/debts/extra  setExtraPaymentInput  setExtraPayment(dir, result.data)\n *     /api/debts/terms  setDebtTermsInput     setDebtTerms(dir, result.data)\n * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError\n * included) are not caught here; applyChange handles them.\n */\nasync function applyDebtChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/debts/extra\") {\n    const result = setExtraPaymentInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await setExtraPayment(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/debts/terms\") {\n    const result = setDebtTermsInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await setDebtTerms(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 25 lines between the apply-debt-change markers; all functions written
```

## Stopped: every marker written
