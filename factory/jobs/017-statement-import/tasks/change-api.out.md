# implement change-api

target: packages/server/src/change-api.ts
markers: apply-import-change

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code, imports, and patterns used by similar functions like `applyExportChange` and `applyDebtChange`.

### Tool read_file

```
{"path":"packages/server/src/change-api.ts"}
```

→

```
    1  // The POST routes: the agent's seven changes and the dashboard's nineteen.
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
   18    removeImportInput,
   19    removeRuleInput,
   20    saveChartInput,
   21    saveImportInput,
   22    setDebtTermsInput,
   23    setExtraPaymentInput,
   24    setLabelInput,
   25  } from "@finapp/shared/agent-inputs";
   26  import { removeChart, saveChart } from "./charts.ts";
   27  import { setDebtTerms, setExtraPayment } from "./debts.ts";
   28  import { saveExport } from "./exports.ts";
   29  import { removeImport, saveImport } from "./imports.ts";
   30  import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
   31  import { addMetric, approveMetric, proposeMetric, rejectMetric, removeMetric } from "./metrics.ts";
   32  import { readOverview } from "./overview.ts";
   33  import { approveBudget, approveGoal, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal } from "./plans.ts";
   34  
   35  export type ChangeReply = { status: 200 | 400 | 404; body: string };
   36  
   37  /** The only paths that accept POST (and only POST). */
   38  export const CHANGE_PATHS: ReadonlySet<string> = new Set([
   39    "/api/agent/label-transactions",
   40    "/api/agent/propose-rule",
   41    "/api/agent/save-chart",
   42    "/api/agent/remove-chart",
   43    "/api/label",
   44    "/api/categories/add",
   45    "/api/rules/approve",
   46    "/api/rules/reject",
   47    "/api/rules/remove",
   48    "/api/charts/remove",
   49    "/api/agent/propose-budget",
   50    "/api/agent/propose-goal",
   51    "/api/budgets/approve",
   52    "/api/goals/approve",
   53    "/api/plans/reject",
   54    "/api/budgets/remove",
   55    "/api/goals/remove",
   56    "/api/debts/extra",
   57    "/api/debts/terms",
   58    "/api/agent/propose-metric",
   59    "/api/agent/export-data",
   60    "/api/metrics/add",
   61    "/api/metrics/approve",
   62    "/api/metrics/reject",
   63    "/api/metrics/remove",
   64    "/api/import/save",
   65    "/api/import/remove",
   66  ]);
   67  
   68  /**
   69   * The budget and goal routes. `data` is the parsed JSON body. Resolves to null for any other
   70   * path. Else: the path's schema safeParse fails: 400, with invalidReply(error). Then:
   71   *     /api/agent/propose-budget  proposeBudgetInput  proposeBudget(dir, input)
   72   *     /api/agent/propose-goal    proposeGoalInput    proposeGoal(dir, input)
   73   *     /api/budgets/approve       approveBudgetInput  approveBudget(dir, input)
   74   *     /api/goals/approve         approveGoalInput    approveGoal(dir, input)
   75   *     /api/plans/reject          proposalIdInput     rejectPlan(dir, input.id)
   76   *     /api/budgets/remove        removeBudgetInput   removeBudget(dir, input.category)
   77   *     /api/goals/remove          removeGoalInput     removeGoal(dir, input.name)
   78   * Success is 200: for the two agent paths the body is JSON.stringify of the function's result, for
   79   * the others JSON.stringify of await readOverview(dir). Errors (ChangeError included) are not
   80   * caught here; applyChange handles them.
   81   */
   82  async function applyPlanChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
   83    if (path === "/api/agent/propose-budget") {
   84      const result = proposeBudgetInput.safeParse(data);
   85      if (!result.success) return invalidReply(result.error);
   86      const reply = await proposeBudget(dir, result.data);
   87      return { status:
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the pattern. Looking at the stub and the doc comment for `applyImportChange`:

1. It handles two paths: `/api/import/save` and `/api/import/remove`
2. For `/api/import/save`: uses `saveImportInput` schema, calls `saveImport(dir, result.data)`
3. For `/api/import/remove`: uses `removeImportInput` schema, calls `removeImport(dir, result.data.importId)`
4. Success returns `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`
5. Schema validation failures return `invalidReply(result.error)`
6. Returns `null` for any other path

I also need to check if `removeImportInput` is imported. Looking at line 18, I see `removeImportInput` is imported from `"@finapp/shared/agent-inputs"`.

Let me also check the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/server/src/import-http.test.ts"}
```

→

```
    1  // Spec 017, AC7: the three import routes, over real HTTP.
    2  import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { fakePdf } from "./fake-pdf.ts";
    8  import { startServer, type RunningServer } from "./server.ts";
    9  import { ACCOUNTS_FILE, writeDataFile } from "./storage.ts";
   10  
   11  const TOKEN = "0f".repeat(32);
   12  const AGENT = "b2".repeat(32);
   13  const ID = "11111111-1111-4111-8111-111111111111";
   14  const SAVE = "/api/import/save";
   15  const REMOVE = "/api/import/remove";
   16  const PDF = "/api/import/pdf";
   17  
   18  const account = { kind: "new", name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100 };
   19  const rows = [{ date: "2026-02-03", description: "Coffee", amountCents: -450 }];
   20  const save = (patch: Record<string, unknown> = {}) => ({ importId: ID, account, rows, ...patch });
   21  
   22  let base: string;
   23  let dir: string;
   24  let server: RunningServer;
   25  
   26  beforeEach(async () => {
   27    base = await mkdtemp(join(tmpdir(), "finapp-import-http-"));
   28    dir = join(base, "sample");
   29    await writeFile(join(base, "index.html"), "<title>page</title>");
   30    await writeDataFile(dir, ACCOUNTS_FILE, []);
   31    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   32  });
   33  afterEach(async () => {
   34    await server.close();
   35    await rm(base, { recursive: true, force: true });
   36  });
   37  
   38  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   39  
   40  function send(path: string, body: string | Buffer | undefined, token: string | null = TOKEN, extra: Record<string, string> = {}, method = "POST"): Promise<Reply> {
   41    const headers: Record<string, string> = { ...extra };
   42    if (token !== null) headers.Authorization = `Bearer ${token}`;
   43    return new Promise((done, fail) => {
   44      const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
   45        const chunks: Buffer[] = [];
   46        res.on("data", (chunk: Buffer) => chunks.push(chunk));
   47        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
   48      });
   49      req.on("error", fail);
   50      req.end(body);
   51    });
   52  }
   53  const post = (path: string, value: unknown) => send(path, JSON.stringify(value));
   54  const revision = async () => JSON.parse((await send("/api/revision", undefined, TOKEN, {}, "GET")).body).revision as number;
   55  const listing = async () => (await readdir(base, { recursive: true })).sort();
   56  const stored = () => readFile(join(dir, "accounts.json"), "utf8");
   57  
   58  function expectError(reply: Reply, status: number, body: string) {
   59    expect([reply.status, reply.body]).toEqual([status, body]);
   60    expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
   61    expect(reply.headers["cache-control"]).toBe("no-store");
   62  }
   63  function json(reply: Reply) {
   64    expect([reply.status, reply.headers["content-type"]]).toEqual([200, "application/json; charset=utf-8"]);
   65    expect(reply.headers["cache-control"]).toBe("no-store");
   66    return JSON.parse(reply.body);
   67  }
   68  
   69  describe("save and remove", () => {
   70    it("saves and removes, replying with the overview", async () => {
   71      const saved = json(await post(SAVE, save()));
   72      expect(saved.accounts).toEqual([{ id: `import-account-${ID}`, name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100, creditLimitCents
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear understanding of what's needed. Let me implement `applyImportChange`:

1. For `/api/import/save`: validate with `saveImportInput.safeParse(data)`, if not success return `invalidReply(result.error)`, then call `saveImport(dir, result.data)`, then return `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`
2. For `/api/import/remove`: validate with `removeImportInput.safeParse(data)`, if not success return `invalidReply(result.error)`, then call `removeImport(dir, result.data.importId)`, then return `{ status: 200, body: JSON.stringify(await readOverview(dir)) }`
3. Return `null` for any other path

Looking at the test at line 110: `expectError(await post(REMOVE, { importId: "SECRET" }), 400, "Invalid input: importId");` - this confirms that `removeImportInput` validates the `importId` field.

Let me write the implementation:

### Tool write_function

```
{"marker":"apply-import-change","code":"async function applyImportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {\n  if (path === \"/api/import/save\") {\n    const result = saveImportInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await saveImport(dir, result.data);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  if (path === \"/api/import/remove\") {\n    const result = removeImportInput.safeParse(data);\n    if (!result.success) return invalidReply(result.error);\n    await removeImport(dir, result.data.importId);\n    const overview = await readOverview(dir);\n    return { status: 200, body: JSON.stringify(overview) };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 25 lines between the apply-import-change markers; all functions written
```

## Stopped: every marker written
