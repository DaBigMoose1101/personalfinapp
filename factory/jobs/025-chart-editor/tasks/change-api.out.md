# implement change-api

target: packages/server/src/change-api.ts
markers: apply-chart-save

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, and patterns used.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's eight changes and the dashboard's twenty-four.
    2  import {
    3    addCategoryInput,
    4    addMetricInput,
    5    metricIdInput,
    6    proposeMetricInput,
    7    approveBudgetInput,
    8    approveGoalInput,
    9    chartIdInput,
   10    approveReceiptInput,
   11    attachReceiptInput,
   12    receiptIdInput,
   13    submitReceiptInput,
   14    exportInput,
   15    labelTransactionsInput,
   16    proposalIdInput,
   17    proposeBudgetInput,
   18    proposeGoalInput,
   19    proposeRuleInput,
   20    removeBudgetInput,
   21    removeGoalInput,
   22    removeImportInput,
   23    removeRuleInput,
   24    saveChartInput,
   25    saveImportInput,
   26    setDebtTermsInput,
   27    setExtraPaymentInput,
   28    setLabelInput,
   29  } from "@finapp/shared/agent-inputs";
   30  import { removeChart, saveChart } from "./charts.ts";
   31  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   32  import type { Email } from "./email.ts";
   33  import { saveExport } from "./exports.ts";
   34  import { EmailError } from "./mail-source.ts";
   35  import { approveReceipt, attachReceipt, rejectReceipt, submitReceipt, unmatchReceipt } from "./receipts.ts";
   36  import { removeImport, saveImport } from "./imports.ts";
   37  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   38  import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
   39  import { readOverview } from "./overview.ts";
   40  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   41  
   42  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   43  
   44  /** The only paths that accept POST (and only POST). */
   45  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   46    "/api/agent/label-transactions",
   47    "/api/agent/propose-rule",
   48    "/api/agent/save-chart",
   49    "/api/agent/remove-chart",
   50    "/api/label",
   51    "/api/categories/add",
   52    "/api/rules/approve",
   53    "/api/rules/reject",
   54    "/api/rules/remove",
   55    "/api/charts/save",
   56    "/api/charts/remove",
   57    "/api/agent/propose-budget",
   58    "/api/agent/propose-goal",
   59    "/api/budgets/approve",
   60    "/api/goals/approve",
   61    "/api/plans/reject",
   62    "/api/budgets/remove",
   63    "/api/goals/remove",
   64    "/api/debts/extra",
   65    "/api/debts/terms",
   66    "/api/agent/propose-metric",
   67    "/api/agent/export-data",
   68    "/api/metrics/add",
   69    "/api/metrics/approve",
   70    "/api/metrics/reject",
   71    "/api/metrics/remove",
   72    "/api/import/save",
   73    "/api/import/remove",
   74    "/api/agent/submit-receipt",
   75    "/api/receipts/approve",
   76    "/api/receipts/reject",
   77    "/api/receipts/unmatch",
   78    "/api/receipts/attach",
   79  ]);
   80  
   81  /**
   82   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   83   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   84   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   85   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   86   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   87   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   88   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   89   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   90   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   91   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   92   * t
```

### Tool read_file

```
{"path":"packages/server/src/chart-save-http.test.ts"}
```

→

```
    1  // 025 AC3 and AC4: the dashboard's save route, and the preview computing what the server does.
    2  import { mkdtemp, rm, writeFile } from "node:fs/promises";
    3  import { request } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { chartData, chartDataSet } from "@finapp/shared/charts";
    7  import type { Overview } from "@finapp/shared/overview";
    8  import type { ChartSpec } from "@finapp/shared/schemas";
    9  import { afterEach, beforeEach, describe, expect, it } from "vitest";
   10  import { CHANGE_PATHS } from "./change-api.ts";
   11  import { readOverview } from "./overview.ts";
   12  import { startServer, type RunningServer } from "./server.ts";
   13  import {
   14    ACCOUNTS_FILE, CATEGORIES_FILE, LABELS_FILE, listChartIds, listCharts, RECEIPTS_FILE, RULES_FILE,
   15    writeChart, writeDataFile, writeTransactions,
   16  } from "./storage.ts";
   17  
   18  const TOKEN = "0f".repeat(32);
   19  const AGENT = "b2".repeat(32);
   20  const ID = "11111111-1111-4111-8111-111111111111";
   21  const NOBODY = "99999999-9999-4999-8999-999999999999";
   22  const RECEIPT = "33333333-3333-4333-8333-333333333333";
   23  const SPEC: ChartSpec = { title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12 };
   24  
   25  let base: string;
   26  let dir: string;
   27  let server: RunningServer;
   28  
   29  const tx = (id: string, date: string, amountCents: number, merchant: string) => ({
   30    id, accountId: "a1", date, amountCents, description: merchant.toUpperCase(), merchant, pending: false, pendingTransactionId: null,
   31  });
   32  
   33  beforeEach(async () => {
   34    base = await mkdtemp(join(tmpdir(), "finapp-chart-save-"));
   35    dir = join(base, "sample");
   36    await writeFile(join(base, "index.html"), "<title>page</title>");
   37    await writeDataFile(dir, ACCOUNTS_FILE, [
   38      { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   39    ]);
   40    await writeTransactions(dir, "2026-01", [tx("t1", "2026-01-05", -1500, "Cafe"), tx("t2", "2026-01-09", 90000, "Employer")]);
   41    await writeTransactions(dir, "2026-02", [tx("t3", "2026-02-05", -2500, "Cafe"), tx("t4", "2026-02-07", -700, "Grocer")]);
   42    await writeDataFile(dir, LABELS_FILE, { t4: { category: "groceries", setBy: "agent" } });
   43    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
   44    await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
   45    await writeDataFile(dir, RECEIPTS_FILE, [{
   46      id: RECEIPT, inboxId: "in1", messageId: "<m1@x>", sender: "shop@x.test", subject: "Receipt", receivedAt: "2026-02-10T10:00:00.000Z",
   47      merchant: "Bakery", amountCents: 999, date: "2026-02-10", category: "dining", mentionsRefund: false, status: "approved",
   48    }] as never);
   49    await writeChart(dir, ID, SPEC);
   50    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   51  });
   52  afterEach(async () => {
   53    await server.close();
   54    await rm(base, { recursive: true, force: true });
   55  });
   56  
   57  function send(path: string, body: unknown, token: string | null, method = "POST"): Promise<{ status: number; body: string }> {
   58    const headers: Record<string, string> = { "Content-Type": "application/json" };
   59    if (token !== null) headers.Authorization = `Bearer ${token}`;
   60    return new Promise((done, fail) => {
   61      const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
   62        const chunks: Buffer[] = [];
   63        res.on("data", (chunk: Buffer) => chunks.push(chunk));
   64        res.on("end", () => done({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
   65      });
   66      req.on("error", fail);
   67      req.end(
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture. The `applyChartSave` function needs to:

1. Parse `data` using `saveChartInput.safeParse(data)`
2. If validation fails, return `invalidReply(result.error)`
3. If validation succeeds, call `saveChart(dir, result.data)`
4. Then read the overview with `readOverview(dir)` and return `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`

Looking at the doc comment:
- `saveChartInput` safeParse fails: return invalidReply(result.error)
- Else saveChart(dir, result.data), and reply { status: 200, body: JSON.stringify(await readOverview(dir)) }
- Errors (ChangeError included) are not caught here; applyChange handles them.

The signature is:
```ts
async function applyChartSave(dir: string, data: unknown): Promise<ChangeReply>
```

This is straightforward. Let me write the implementation.

### Tool write_function

```
{"marker":"apply-chart-save","code":"// FACTORY:BEGIN apply-chart-save\n/**\n * The dashboard's POST /api/charts/save. `data` is the parsed JSON body. saveChartInput\n * safeParse fails: return invalidReply(result.error). Else saveChart(dir, result.data), and\n * reply { status: 200, body: JSON.stringify(await readOverview(dir)) } (the overview, not\n * saveChart's result). Errors (ChangeError included) are not caught here; applyChange handles\n * them.\n */\nasync function applyChartSave(dir: string, data: unknown): Promise<ChangeReply> {\n  const result = saveChartInput.safeParse(data);\n  if (!result.success) return invalidReply(result.error);\n  await saveChart(dir, result.data);\n  const overview = await readOverview(dir);\n  return { status: 200, body: JSON.stringify(overview) };\n}\n// FACTORY:END apply-chart-save"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code. Let me write just the function body without those markers.

### Tool write_function

```
{"marker":"apply-chart-save","code":"/**\n * The dashboard's POST /api/charts/save. `data` is the parsed JSON body. saveChartInput\n * safeParse fails: return invalidReply(result.error). Else saveChart(dir, result.data), and\n * reply { status: 200, body: JSON.stringify(await readOverview(dir)) } (the overview, not\n * saveChart's result). Errors (ChangeError included) are not caught here; applyChange handles\n * them.\n */\nasync function applyChartSave(dir: string, data: unknown): Promise<ChangeReply> {\n  const result = saveChartInput.safeParse(data);\n  if (!result.success) return invalidReply(result.error);\n  await saveChart(dir, result.data);\n  const overview = await readOverview(dir);\n  return { status: 200, body: JSON.stringify(overview) };\n}"}
```

→

```
OK: wrote 14 lines between the apply-chart-save markers; all functions written
```

## Stopped: every marker written
