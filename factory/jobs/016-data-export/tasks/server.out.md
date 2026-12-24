# implement server

target: packages/server/src/server.ts
markers: respond-to-export

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be done:

1. I need to implement the `respondToExport` function in `packages/server/src/server.ts`
2. The function handles GET or HEAD requests to `/api/export`
3. It follows a specific order of operations:
   - Parse query and validate it
   - Validate input with exportInput.safeParse
   - Build the export file
   - Handle errors appropriately

Let me first read the necessary files to understand the types and helpers available.

### Tool read_file

```
{"path":"packages/server/src/server.ts"}
```

→

```
    1  import { readFile, stat } from "node:fs/promises";
    2  import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
    3  import { join } from "node:path";
    4  import { SERVER_HOST } from "@finapp/shared";
    5  import { exportInput } from "@finapp/shared/agent-inputs";
    6  import { parseQuery, readAgentReport } from "./agent-api.ts";
    7  import { applyBankRequest, BANK_ROUTES } from "./bank-api.ts";
    8  import type { Banks } from "./banks.ts";
    9  import { applyChange, CHANGE_PATHS } from "./change-api.ts";
   10  import { applyChatRequest, CHAT_ROUTES } from "./chat-api.ts";
   11  import type { Chat } from "./chat.ts";
   12  import { buildExport } from "./exports.ts";
   13  import { ChangeError } from "./labeling.ts";
   14  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
   15  import { readOverview } from "./overview.ts";
   16  import { currentRevision } from "./queue.ts";
   17  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   18  import { DataFileError } from "./storage.ts";
   19  
   20  export type RunningServer = {
   21    host: string;
   22    port: number;
   23    url: string;
   24    close(): Promise<void>;
   25  };
   26  
   27  /**
   28   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   29   * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
   30   * behind /api/chat, and in sandbox mode the banks behind /api/banks.
   31   */
   32  export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat; banks?: Banks };
   33  
   34  const SECURITY_HEADERS = {
   35    "Content-Security-Policy":
   36      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   37    "X-Content-Type-Options": "nosniff",
   38    "Referrer-Policy": "no-referrer",
   39    "Cache-Control": "no-cache",
   40  };
   41  
   42  /** The largest request body a change may send. */
   43  const MAX_BODY_BYTES = 256 * 1024;
   44  
   45  const TEXT_PLAIN = "text/plain; charset=utf-8";
   46  const JSON_TYPE = "application/json; charset=utf-8";
   47  
   48  /**
   49   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   50   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   51   * then ends the response with `body`. Never adds CORS headers. No special case for
   52   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   53   */
   54  function respond(
   55    res: ServerResponse,
   56    status: number,
   57    contentType: string,
   58    body: string | Buffer,
   59    extraHeaders: Record<string, string> = {},
   60  ): void {
   61    const headers = {
   62      ...SECURITY_HEADERS,
   63      "Content-Type": contentType,
   64      "Content-Length": Buffer.byteLength(body),
   65      ...extraHeaders,
   66    };
   67    res.writeHead(status, headers);
   68    res.end(body);
   69  }
   70  
   71  // FACTORY:BEGIN respond-to-export
   72  /**
   73   * Answers GET or HEAD /api/export, after the token check. `query` is the text after "?", or "".
   74   * Every reply is sent with respond() and "Cache-Control": "no-store"; errors are TEXT_PLAIN.
   75   * In order:
   76   * - parseQuery(query) is null (a repeated key or "__proto__"): 400 "Invalid input";
   77   * - exportInput.safeParse of it fails: 400 "Invalid input: <path of the first issue joined with
   78   *   '.'>", or "Invalid input" if that path is empty. Never a value, key name from the request
   79   *   or zod's message;
   80   * - file = await buildExport(dir, data): 200 with file.body, file.contentType and also the header
   81   *   "Content-Disposition": `attachment; filename="<file.fileName>"`;
   82   * - a ChangeError: its status and message; a DataFileError: 500 with its message; any other
   83   *   failu
```

### Tool read_file

```
{"path":"packages/shared/src/agent-inputs.ts"}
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

### Tool read_file

```
{"path":"packages/server/src/agent-api.ts"}
```

→

```
    1  // The reports behind /api/agent/<name>. Read-only.
    2  import { accountsInput, cashFlowInput, categoriesInput, costCutsInput, debtPayoffInput, forecastInput, listChartsInput, metricsInput, moneyFlowInput, plansInput, spendingLimitInput, transactionsInput } from "@finapp/shared/agent-inputs";
    3  import {
    4    accountsReport,
    5    cashFlowReport,
    6    categoriesReport,
    7    forecastReport,
    8    moneyFlowReport,
    9    ReportInputError,
   10    spendingLimitReport,
   11    costCutsReport,
   12    debtPayoffReport,
   13    transactionsReport,
   14  } from "@finapp/shared/reports";
   15  import { metricsReport } from "./metrics.ts";
   16  import { readDataSet, readDebtPayoff, readLabelSources, sortCharts } from "./overview.ts";
   17  import { plansReport } from "./plans.ts";
   18  import { CATEGORIES_FILE, listCharts, readDataFile } from "./storage.ts";
   19  
   20  export type AgentReply = { status: 200 | 400 | 404; body: string };
   21  
   22  /** Query keys whose values are numbers. */
   23  const NUMBER_KEYS = new Set(["limit", "offset", "months"]);
   24  
   25  /**
   26   * Turns a query string (without "?") into an object, parsed with URLSearchParams. Returns null
   27   * if any key appears more than once, or if any key is "__proto__". The value of a key in NUMBER_KEYS becomes a number only if
   28   * it matches /^\d{1,7}$/; otherwise, and for all other keys, it stays a string. Build the object
   29   * with Object.fromEntries, so that no key is treated specially. "" gives {}. Never throws.
   30   */
   31  export function parseQuery(query: string): Record<string, unknown> | null {
   32    const params = new URLSearchParams(query);
   33    const entries: [string, string][] = [];
   34  
   35    for (const [key, value] of params.entries()) {
   36      entries.push([key, value]);
   37    }
   38  
   39    // Check for duplicate keys and "__proto__"
   40    const keyCount = new Map<string, number>();
   41    for (const [key] of entries) {
   42      if (key === "__proto__") return null;
   43      keyCount.set(key, (keyCount.get(key) ?? 0) + 1);
   44    }
   45    for (const count of keyCount.values()) {
   46      if (count > 1) return null;
   47    }
   48  
   49    // Build pairs with number conversion
   50    const pairs: [string, unknown][] = [];
   51    for (const [key, value] of entries) {
   52      if (NUMBER_KEYS.has(key)) {
   53        if (/^\d{1,7}$/.test(value)) {
   54          pairs.push([key, Number(value)]);
   55        } else {
   56          pairs.push([key, value]);
   57        }
   58      } else {
   59        pairs.push([key, value]);
   60      }
   61    }
   62  
   63    return Object.fromEntries(pairs);
   64  }
   65  
   66  /**
   67   * The saved charts for the agent: listCharts(dir) in sortCharts order, each as { id, type,
   68   * show, groupBy, months, category, untrusted: { title, merchant } }, with category and
   69   * merchant null when the spec has none. Exactly these keys.
   70   */
   71  export async function chartsReport(dir: string): Promise<{
   72    charts: {
   73      id: string;
   74      type: string;
   75      show: string[];
   76      groupBy: string;
   77      months: number;
   78      category: string | null;
   79      untrusted: { title: string; merchant: string | null };
   80    }[];
   81  }> {
   82    const charts = await listCharts(dir);
   83    const sorted = sortCharts(charts);
   84    return {
   85      charts: sorted.map((c) => ({
   86        id: c.id,
   87        type: c.spec.type,
   88        show: c.spec.show,
   89        groupBy: c.spec.groupBy,
   90        months: c.spec.months,
   91        category: c.spec.category ?? null,
   92        untrusted: { title: c.spec.title, merchant: c.spec.merchant ?? null },
   93      })),
   94    };
   95  }
   96  
   97  /**
   98   * Answers one agent request. `name` is "categories", "accounts", "transactions", "cash-flow" or
 
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me also look at the test file to understand what cases need to be handled:

### Tool read_file

```
{"path":"packages/server/src/exports-http.test.ts"}
```

→

```
    1  // Spec 016, AC7 and AC8: the two export routes, over real HTTP.
    2  import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { startServer, type RunningServer } from "./server.ts";
    8  import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";
    9  
   10  const TOKEN = "0f".repeat(32);
   11  const AGENT = "b2".repeat(32);
   12  const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
   13  const GET = "/api/export";
   14  const POST = "/api/agent/export-data";
   15  
   16  let base: string;
   17  let dir: string;
   18  let server: RunningServer;
   19  
   20  beforeEach(async () => {
   21    base = await mkdtemp(join(tmpdir(), "finapp-export-http-"));
   22    dir = join(base, "sample");
   23    await writeFile(join(base, "index.html"), "<title>page</title>");
   24    await writeDataFile(dir, ACCOUNTS_FILE, [
   25      { id: "a1", name: "SecretBankName", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
   26    ]);
   27    await writeTransactions(dir, "2026-02", [
   28      { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "=SECRETTEXT", merchant: "Shop", pending: false, pendingTransactionId: null },
   29    ]);
   30    server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
   31  });
   32  afterEach(async () => {
   33    await server.close();
   34    await rm(base, { recursive: true, force: true });
   35  });
   36  
   37  type Reply = { status: number; headers: IncomingHttpHeaders; bytes: Buffer; body: string };
   38  
   39  function send(path: string, token: string | null, method = "GET", body?: string, extra: Record<string, string> = {}): Promise<Reply> {
   40    const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
   41    if (token !== null) headers.Authorization = `Bearer ${token}`;
   42    return new Promise((done, fail) => {
   43      const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
   44        const chunks: Buffer[] = [];
   45        res.on("data", (chunk: Buffer) => chunks.push(chunk));
   46        res.on("end", () => {
   47          const bytes = Buffer.concat(chunks);
   48          done({ status: res.statusCode ?? 0, headers: res.headers, bytes, body: bytes.toString("utf8") });
   49        });
   50      });
   51      req.on("error", fail);
   52      req.end(body);
   53    });
   54  }
   55  
   56  const get = (query: string, token: string | null = TOKEN, extra: Record<string, string> = {}) =>
   57    send(`${GET}?${query}`, token, "GET", undefined, extra);
   58  const post = (body: unknown, token: string | null = AGENT, extra: Record<string, string> = {}) =>
   59    send(POST, token, "POST", typeof body === "string" ? body : JSON.stringify(body), extra);
   60  const revision = async () => JSON.parse((await send("/api/revision", TOKEN)).body).revision as number;
   61  const listing = async () => (await readdir(base, { recursive: true })).sort();
   62  
   63  describe("GET /api/export", () => {
   64    it("replies with the CSV file, by default, writing nothing and keeping the revision", async () => {
   65      const before = await listing();
   66      const was = await revision();
   67      const reply = await get("dataSet=accounts");
   68      expect(reply.status).toBe(200);
   69      expect(reply.headers["content-type"]).toBe("text/csv; charset=utf-8");
   70      expect(reply.headers["content-disposition"]).toBe('attachment; filename="accounts.csv"');
   71      expect(reply.headers["cache-control"]).toBe("no-store");
   7
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture. Let me implement the `respondToExport` function based on the doc comment and the test cases:

1. Parse the query - if `parseQuery(query)` returns null, respond with 400 "Invalid input"
2. Validate with `exportInput.safeParse` - if it fails, respond with 400 and the error path (or "Invalid input" if path is empty)
3. Build the export with `await buildExport(dir, data)` - respond with 200, file.body, file.contentType, and Content-Disposition header
4. Handle errors:
   - ChangeError: use its status and message
   - DataFileError: 500 with its message
   - Any other: 500 "Internal error"

The function must:
- Always include "Cache-Control": "no-store"
- Errors are TEXT_PLAIN
- Never rejects
- Writes nothing (meaning it doesn't write to file system directly, just responds)

Looking at the tests:
- `dataSet=accounts` with default format should give CSV
- `dataSet=cash-flow&format=xlsx` should give Excel
- HEAD requests should work without body
- Various invalid inputs should return 400 with appropriate messages
- Damaged data files should return 500 with the error message

Let me write the implementation:

### Tool write_function

```
{"marker":"respond-to-export","code":"// FACTORY:BEGIN respond-to-export\n/**\n * Answers GET or HEAD /api/export, after the token check. `query` is the text after \"?\", or \"\".\n * Every reply is sent with respond() and \"Cache-Control\": \"no-store\"; errors are TEXT_PLAIN.\n * In order:\n * - parseQuery(query) is null (a repeated key or \"__proto__\"): 400 \"Invalid input\";\n * - exportInput.safeParse of it fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never a value, key name from the request\n *   or zod's message;\n * - file = await buildExport(dir, data): 200 with file.body, file.contentType and also the header\n *   \"Content-Disposition\": `attachment; filename=\"<file.fileName>\"`;\n * - a ChangeError: its status and message; a DataFileError: 500 with its message; any other\n *   failure: 500 \"Internal error\".\n * Never rejects. Writes nothing.\n */\nasync function respondToExport(res: ServerResponse, dir: string, query: string): Promise<void> {\n  try {\n    const parsed = parseQuery(query);\n    if (parsed === null) {\n      respond(res, 400, TEXT_PLAIN, \"Invalid input\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n\n    const result = exportInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path.join(\".\") ?? \"\";\n      const message = path ? `Invalid input: ${path}` : \"Invalid input\";\n      respond(res, 400, TEXT_PLAIN, message, { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n\n    const file = await buildExport(dir, result.data);\n    respond(res, 200, file.contentType, file.body, {\n      \"Cache-Control\": \"no-store\",\n      \"Content-Disposition\": `attachment; filename=\"${file.fileName}\"`,\n    });\n  } catch (err) {\n    if (err instanceof ChangeError) {\n      respond(res, err.status, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else if (err instanceof DataFileError) {\n      respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}\n// FACTORY:END respond-to-export"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code. Let me write just the function body without those markers.

### Tool write_function

```
{"marker":"respond-to-export","code":"/**\n * Answers GET or HEAD /api/export, after the token check. `query` is the text after \"?\", or \"\".\n * Every reply is sent with respond() and \"Cache-Control\": \"no-store\"; errors are TEXT_PLAIN.\n * In order:\n * - parseQuery(query) is null (a repeated key or \"__proto__\"): 400 \"Invalid input\";\n * - exportInput.safeParse of it fails: 400 \"Invalid input: <path of the first issue joined with\n *   '.'>\", or \"Invalid input\" if that path is empty. Never a value, key name from the request\n *   or zod's message;\n * - file = await buildExport(dir, data): 200 with file.body, file.contentType and also the header\n *   \"Content-Disposition\": `attachment; filename=\"<file.fileName>\"`;\n * - a ChangeError: its status and message; a DataFileError: 500 with its message; any other\n *   failure: 500 \"Internal error\".\n * Never rejects. Writes nothing.\n */\nasync function respondToExport(res: ServerResponse, dir: string, query: string): Promise<void> {\n  try {\n    const parsed = parseQuery(query);\n    if (parsed === null) {\n      respond(res, 400, TEXT_PLAIN, \"Invalid input\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n\n    const result = exportInput.safeParse(parsed);\n    if (!result.success) {\n      const path = result.error.issues[0]?.path.join(\".\") ?? \"\";\n      const message = path ? `Invalid input: ${path}` : \"Invalid input\";\n      respond(res, 400, TEXT_PLAIN, message, { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n\n    const file = await buildExport(dir, result.data);\n    respond(res, 200, file.contentType, file.body, {\n      \"Cache-Control\": \"no-store\",\n      \"Content-Disposition\": `attachment; filename=\"${file.fileName}\"`,\n    });\n  } catch (err) {\n    if (err instanceof ChangeError) {\n      respond(res, err.status, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else if (err instanceof DataFileError) {\n      respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}"}
```

→

```
OK: wrote 45 lines between the respond-to-export markers; all functions written
```

## Stopped: every marker written
