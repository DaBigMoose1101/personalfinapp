# implement change-api

target: packages/server/src/change-api.ts
markers: apply-plan-change

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, and the pattern used for other routes.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's six changes and the dashboard's eleven.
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
   16    setLabelInput,
   17  } from "@finapp/shared/agent-inputs";
   18  import { removeChart, saveChart } from "./charts.ts";
   19  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   20  import { readOverview } from "./overview.ts";
   21  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   22  
   23  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   24  
   25  /** The only paths that accept POST (and only POST). */
   26  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   27    "/api/agent/label-transactions",
   28    "/api/agent/propose-rule",
   29    "/api/agent/save-chart",
   30    "/api/agent/remove-chart",
   31    "/api/label",
   32    "/api/categories/add",
   33    "/api/rules/approve",
   34    "/api/rules/reject",
   35    "/api/rules/remove",
   36    "/api/charts/remove",
   37    "/api/agent/propose-budget",
   38    "/api/agent/propose-goal",
   39    "/api/budgets/approve",
   40    "/api/goals/approve",
   41    "/api/plans/reject",
   42    "/api/budgets/remove",
   43    "/api/goals/remove",
   44  ]);
   45  
   46  // FACTORY:BEGIN apply-plan-change
   47  /**
   48   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   49   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   50   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   51   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   52   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   53   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   54   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   55   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   56   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   57   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   58   * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
   59   * caught here; applyChange handles them.
   60   */
   61  async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
   62    throw new Error("not implemented");
   63  }
   64  // FACTORY:END apply-plan-change
   65  
   66  /** 400 "Invalid input: <path of the first issue joined with '.'>", never a value or zod's message. */
   67  function invalidReply(error: { issues: { path: PropertyKey[] }[] }): ChangeReply {
   68    const path = error.issues[0]?.path.join(".") ?? "";
   69    return { status: 400, body: path ? `Invalid input: ${path}` : "Invalid input" };
   70  }
   71  
   72  /**
   73   * Makes one change. `path` is one of CHANGE_PATHS (anything else: 404 "Not found") and `text` is
   74   * the request body. In order:
   75   * - JSON.parse(text) fails: 400 "Invalid input";
   76   * - the path's schema safeParse fails: 400 "Invalid input: <path of the first issue joined with
   77   *   '.'>", or "Invalid input" if that path is empty. Never include a value, a key the schema does
   78   *   not name, or the zod message;
   79   * - call the path's function:
   80   *     /api/agent/label-transactions  labelTransactionsInput  labelTransact
```

### Tool read_file

```
{"path":"packages/server/src/plans-http.test.ts"}
```

→

```
    1  // AC6 to AC8: the eight plan routes, over real HTTP.
    2  import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { startServer, type RunningServer } from "./server.ts";
    8  import { ACCOUNTS_FILE, writeDataFile, writeProposal, writeTransactions } from "./storage.ts";
    9  
   10  const TOKEN = "0f".repeat(32);
   11  const AGENT = "b2".repeat(32);
   12  const BUDGET_ID = "11111111-1111-4111-8111-111111111111";
   13  const GOAL_ID = "22222222-2222-4222-8222-222222222222";
   14  const RULE_ID = "33333333-3333-4333-8333-333333333333";
   15  const LIMIT = 256 * 1024;
   16  
   17  const POSTS = [
   18    { path: "/api/agent/propose-budget", token: AGENT, other: TOKEN, file: "budgets.json", body: { category: "travel", monthlyLimit: "10" } },
   19    { path: "/api/agent/propose-goal", token: AGENT, other: TOKEN, file: "goals.json", body: { name: "Boat", targetAmount: "10" } },
   20    { path: "/api/budgets/approve", token: TOKEN, other: AGENT, file: "budgets.json", body: { id: BUDGET_ID, monthlyLimit: "500" } },
   21    { path: "/api/goals/approve", token: TOKEN, other: AGENT, file: "goals.json", body: { id: GOAL_ID, targetAmount: "9", targetDate: "2099-01-01" } },
   22    { path: "/api/plans/reject", token: TOKEN, other: AGENT, file: `proposals/${BUDGET_ID}.json`, body: { id: BUDGET_ID } },
   23    { path: "/api/budgets/remove", token: TOKEN, other: AGENT, file: "budgets.json", body: { category: "dining" } },
   24    { path: "/api/goals/remove", token: TOKEN, other: AGENT, file: "goals.json", body: { name: "Car" } },
   25  ];
   26  const route = (path: string) => POSTS.find((r) => r.path === path)!;
   27  
   28  let base: string;
   29  let dir: string;
   30  let server: RunningServer;
   31  
   32  beforeEach(async () => {
   33    base = await mkdtemp(join(tmpdir(), "finapp-plans-http-"));
   34    dir = join(base, "sample");
   35    await writeFile(join(base, "index.html"), "<title>page</title>");
   36    await writeDataFile(dir, ACCOUNTS_FILE, [
   37      { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   38    ]);
   39    await writeTransactions(dir, "2026-02", [
   40      { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
   41    ]);
   42    await writeFile(join(dir, "budgets.json"), '{"dining":100}\n');
   43    await writeFile(join(dir, "goals.json"), '{"Car":{"targetCents":100,"targetDate":null}}\n');
   44    await writeProposal(dir, BUDGET_ID, { kind: "budget", category: "dining", limitCents: 45000 });
   45    await writeProposal(dir, GOAL_ID, { kind: "goal", name: "Trip", targetCents: 500, targetDate: null });
   46    await writeProposal(dir, RULE_ID, { kind: "rule", merchant: "Shop", category: "shopping" });
   47    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   48  });
   49  afterEach(async () => {
   50    await server.close();
   51    await rm(base, { recursive: true, force: true });
   52  });
   53  
   54  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   55  
   56  function send(path: string, body: string | Buffer | undefined, token: string | null, extra: Record<string, string> = {}, method = "POST"): Promise<Reply> {
   57    const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
   58    if (token !== null) headers.Authorization = `Bearer ${token}`;
   59    return new Promise((done, fail) => {
   60      const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the pattern. Looking at the existing code in `change-api.ts`, I can see how other routes are handled. The `applyPlanChange` function needs to handle these 7 paths:

1. `/api/agent/propose-budget` - uses `proposeBudgetInput` schema, calls `proposeBudget(dir, input)`, returns JSON.stringify of result
2. `/api/agent/propose-goal` - uses `proposeGoalInput` schema, calls `proposeGoal(dir, input)`, returns JSON.stringify of result
3. `/api/budgets/approve` - uses `approveBudgetInput` schema, calls `approveBudget(dir, input)`, returns JSON.stringify of readOverview(dir)
4. `/api/goals/approve` - uses `approveGoalInput` schema, calls `approveGoal(dir, input)`, returns JSON.stringify of readOverview(dir)
5. `/api/plans/reject` - uses `proposalIdInput` schema, calls `rejectPlan(dir, input.id)`, returns JSON.stringify of readOverview(dir)
6. `/api/budgets/remove` - uses `removeBudgetInput` schema, calls `removeBudget(dir, input.category)`, returns JSON.stringify of readOverview(dir)
7. `/api/goals/remove` - uses `removeGoalInput` schema, calls `removeGoal(dir, input.name)`, returns JSON.stringify of readOverview(dir)

For paths not in this list, return `null`.

For each path:
1. Parse data with the schema's safeParse
2. If not successful, return invalidReply(error)
3. Call the function
4. Return the appropriate response

Let me write the implementation:

### Tool write_function

```
{"marker":"apply-plan-change","code":"// FACTORY:BEGIN apply-plan-change\n/**\n * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other\n * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:\n *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)\n *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)\n *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)\n *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)\n *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)\n *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)\n *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)\n * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for\n * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not\n * caught here; applyChange handles them.\n */\nasync function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/propose-budget\") {\n    const result = proposeBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeBudget(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/agent/propose-goal\") {\n    const result = proposeGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeGoal(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/budgets/approve\") {\n    const result = approveBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveBudget(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/goals/approve\") {\n    const result = approveGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveGoal(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/plans/reject\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await rejectPlan(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/budgets/remove\") {\n    const result = removeBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeBudget(dir, result.data.category);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/goals/remove\") {\n    const result = removeGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeGoal(dir, result.data.name);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}\n// FACTORY:END apply-plan-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without those lines.

### Tool write_function

```
{"marker":"apply-plan-change","code":"/**\n * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other\n * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:\n *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)\n *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)\n *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)\n *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)\n *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)\n *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)\n *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)\n * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for\n * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not\n * caught here; applyChange handles them.\n */\nasync function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/agent/propose-budget\") {\n    const result = proposeBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeBudget(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/agent/propose-goal\") {\n    const result = proposeGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    const reply = await proposeGoal(dir, result.data);\n    return { status: 200, body: JSON.stringify(reply) };\n  }\n  if (path === \"/api/budgets/approve\") {\n    const result = approveBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveBudget(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/goals/approve\") {\n    const result = approveGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await approveGoal(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/plans/reject\") {\n    const result = proposalIdInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await rejectPlan(dir, result.data.id);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/budgets/remove\") {\n    const result = removeBudgetInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeBudget(dir, result.data.category);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/goals/remove\") {\n    const result = removeGoalInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeGoal(dir, result.data.name);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 64 lines between the apply-plan-change markers; all functions written
```

## Stopped: every marker written
