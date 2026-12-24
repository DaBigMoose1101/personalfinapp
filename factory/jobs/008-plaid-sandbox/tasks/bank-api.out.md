# implement bank-api

target: packages/server/src/bank-api.ts
markers: apply-bank-request

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the test file to understand the context better.

### Tool read_file

```
{"path":"packages/server/src/bank-api.ts"}
```

→

```
    1  // The bank routes' work, apart from HTTP.
    2  import { chatEmptyInput } from "@finapp/shared/agent-inputs";
    3  import { BankError, type Banks } from "./banks.ts";
    4  
    5  export type BankReply = { status: 200 | 400 | 404 | 409 | 502; body: string };
    6  
    7  /** The bank routes and the one method each accepts (GET includes HEAD). */
    8  export const BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
    9    ["/api/banks", "GET"],
   10    ["/api/banks/connect", "POST"],
   11    ["/api/banks/cancel", "POST"],
   12    ["/api/banks/sync", "POST"],
   13  ]);
   14  
   15  // FACTORY:BEGIN apply-bank-request
   16  /**
   17   * Answers one bank route whose method and token have been checked. A 200 body is JSON.stringify of
   18   * the BankState.
   19   * - "/api/banks": banks.state() (`text` is ignored).
   20   * - a POST path: JSON.parse(text) fails, or chatEmptyInput.safeParse (it accepts only {}) fails:
   21   *   400 "Invalid input" (never echo any of the input). Then "/api/banks/connect": await
   22   *   banks.connect(); "/api/banks/cancel": banks.cancel(); "/api/banks/sync":
   23   *   banks.sync({ refresh: true }).
   24   * - a BankError thrown or rejected: its status, and its message as the body.
   25   * - any other path: 404 "Not found". Other errors are not caught.
   26   */
   27  export async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {
   28    throw new Error("not implemented");
   29  }
   30  // FACTORY:END apply-bank-request
```

### Tool read_file

```
{"path":"packages/server/src/banks.ts"}
```

→

```
    1  // The connected banks: connecting through Plaid Hosted Link, syncing, and what the dashboard sees.
    2  import type { BankState } from "@finapp/shared/banks";
    3  import { applyBankUpdate, fetchBank, SYNC_STATE_FILE, type SyncState } from "./bank-sync.ts";
    4  import { PlaidError, type LinkResult, type PlaidClient } from "./plaid-client.ts";
    5  import { PLAID_ITEMS_FILE, type PlaidItem } from "./plaid-files.ts";
    6  import { DataFileError, readDataFile, writeDataFile } from "./storage.ts";
    7  
    8  export const BUSY_MESSAGE = "The app is already working on your banks. Wait until it finishes.";
    9  export const NOT_CONNECTED_MESSAGE = "The bank wasn't connected.";
   10  export const ALREADY_CONNECTED_MESSAGE = "That bank is already connected.";
   11  
   12  export const LINK_CHECK_MS = 2000;
   13  export const LINK_TIMEOUT_MS = 30 * 60 * 1000;
   14  export const HISTORY_WAIT_MS = 5000;
   15  /** How often a new bank's first sync is repeated while its history is incomplete. */
   16  export const HISTORY_REPEATS = 12;
   17  export const REFRESH_WAIT_MS = 3000;
   18  
   19  export class BankError extends Error {
   20    override name = "BankError";
   21    status: 409 | 502;
   22    constructor(message: string, status: 409 | 502) {
   23      super(message);
   24      this.status = status;
   25    }
   26  }
   27  
   28  export type Banks = {
   29    state(): BankState;
   30    connect(): Promise<BankState>;
   31    cancel(): BankState;
   32    sync(options: { refresh: boolean }): BankState;
   33    close(): Promise<void>;
   34  };
   35  
   36  export type BanksOptions = {
   37    client: PlaidClient | null;
   38    setup: string | null;
   39    /** The data set directory. */
   40    dir: string;
   41    configDir: string;
   42    now?: () => Date;
   43    /** Resolves after `ms`, or at once when the signal aborts. Replaced in tests. */
   44    wait?: (ms: number, signal: AbortSignal) => Promise<void>;
   45  };
   46  
   47  type LinkDone = Extract<LinkResult, { status: "done" }>;
   48  
   49  // FACTORY:BEGIN bank-error-message
   50  /**
   51   * What to tell the user about a failure. A PlaidError by code:
   52   * "UNREACHABLE": "Couldn't reach Plaid. Try again."
   53   * "INVALID_API_KEYS": "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."
   54   * "ITEM_LOGIN_REQUIRED": "This bank needs a new sign-in, which the app can't do yet."
   55   * any other code or null: "Plaid couldn't complete the request. Try again later."
   56   * A DataFileError: its message. Anything else: "Couldn't save the bank's data."
   57   */
   58  export function bankErrorMessage(error: unknown): string {
   59    throw new Error("not implemented");
   60  }
   61  // FACTORY:END bank-error-message
   62  
   63  // FACTORY:BEGIN delay
   64  /**
   65   * Resolves (never rejects) after `ms` milliseconds (setTimeout), or at once when `signal` is or
   66   * becomes aborted, clearing the timer. Removes its abort listener when the timer fires.
   67   */
   68  export function delay(ms: number, signal: AbortSignal): Promise<void> {
   69    throw new Error("not implemented");
   70  }
   71  // FACTORY:END delay
   72  
   73  class BankManager implements Banks {
   74    private client: PlaidClient | null;
   75    private setup: string | null;
   76    private dir: string;
   77    private configDir: string;
   78    private now: () => Date;
   79    private wait: (ms: number, signal: AbortSignal) => Promise<void>;
   80    private items: PlaidItem[];
   81    private syncStates: SyncState[];
   82    private status: BankState["status"] = "idle";
   83    private linkUrl: string | null = null;
   84    private error: string | null = null;
   85    /** itemId to that bank's last failure. */
   86    private errors = new Map<string, string>();
   87    /** Aborted by cancel() and close(): stops one connect attempt. */
   88    private linkAbort: 
```

### Tool read_file

```
{"path":"packages/server/src/banks-http.test.ts"}
```

→

```
    1  // AC9 and AC10: the four bank routes, with a hand-made Banks and then the real one.
    2  import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { BankState } from "@finapp/shared/banks";
    7  import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { applyBankRequest } from "./bank-api.ts";
    9  import { BankError, createBanks, type Banks } from "./banks.ts";
   10  import { account, page, snapshot, startFakePlaid, transaction } from "./fake-plaid.ts";
   11  import { createPlaidClient } from "./plaid-client.ts";
   12  import { startServer, type RunningServer } from "./server.ts";
   13  
   14  const TOKEN = "a1".repeat(32);
   15  const AGENT_TOKEN = "b2".repeat(32);
   16  const STATE: BankState = { status: "idle", setup: null, linkUrl: null, banks: [], error: "é" };
   17  
   18  const banks = {
   19    state: vi.fn(() => STATE),
   20    connect: vi.fn(async () => STATE),
   21    cancel: vi.fn(() => STATE),
   22    sync: vi.fn((_options: { refresh: boolean }) => STATE),
   23    close: vi.fn(async () => {}),
   24  } satisfies Banks;
   25  
   26  let base: string;
   27  let webRoot: string;
   28  let server: RunningServer;
   29  let sample: RunningServer;
   30  
   31  beforeAll(async () => {
   32    base = await mkdtemp(join(tmpdir(), "finapp-banks-http-"));
   33    webRoot = join(base, "dist");
   34    await mkdir(webRoot);
   35    await writeFile(join(webRoot, "index.html"), "x");
   36    server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base, banks } });
   37    sample = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base } });
   38  });
   39  afterAll(async () => {
   40    await server.close();
   41    await sample.close();
   42    await rm(base, { recursive: true, force: true });
   43  });
   44  beforeEach(() => vi.clearAllMocks());
   45  
   46  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   47  function call(
   48    path: string,
   49    options: { method?: string; token?: string | null; body?: string; headers?: Record<string, string>; on?: RunningServer } = {},
   50  ): Promise<Reply> {
   51    const token = options.token === undefined ? TOKEN : options.token;
   52    const headers = { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...options.headers };
   53    return new Promise((done, fail) => {
   54      const req = request(
   55        { host: "127.0.0.1", port: (options.on ?? server).port, path, method: options.method ?? "GET", headers, agent: false },
   56        (res) => {
   57          const chunks: Buffer[] = [];
   58          res.on("data", (c: Buffer) => chunks.push(c));
   59          res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
   60        },
   61      );
   62      req.on("error", fail);
   63      req.end(options.body);
   64    });
   65  }
   66  
   67  const ROUTES = [
   68    ["GET", "/api/banks", undefined],
   69    ["POST", "/api/banks/connect", "{}"],
   70    ["POST", "/api/banks/cancel", "{}"],
   71    ["POST", "/api/banks/sync", "{}"],
   72  ] as const;
   73  const nothingCalled = () => {
   74    for (const fn of [banks.state, banks.connect, banks.cancel, banks.sync]) expect(fn).not.toHaveBeenCalled();
   75  };
   76  
   77  describe.each(ROUTES)("%s %s", (method, path, body) => {
   78    const options = { method, body };
   79  
   80    it("answers with the state, no-store", async () => {
   81      const reply = await call(path, options);
   82      expect(reply.status).toBe(200);
   83      expect(JSON.parse(reply.body)).toEqual(STATE);
   84      expect(reply.headers["content-type"]).toBe(
```

## Turn 2 (tool_calls)

### Thinking

Let me analyze the requirements and implement the `applyBankRequest` function.

From the doc comment:
1. "/api/banks": return 200 with JSON.stringify of banks.state() (text is ignored)
2. POST paths:
   - First validate: JSON.parse(text) fails OR chatEmptyInput.safeParse fails → 400 "Invalid input"
   - Then route: "/api/banks/connect" → await banks.connect(); "/api/banks/cancel" → banks.cancel(); "/api/banks/sync" → banks.sync({ refresh: true })
3. BankError thrown or rejected: return its status and message as body
4. Any other path: 404 "Not found"
5. Other errors are not caught (but wait, the test shows 500 for other failures...)

Wait, looking at the test:
```
it("answers 500 without details to any other failure", async () => {
  banks.cancel.mockImplementationOnce(() => { throw new Error("SECRET"); });
  const reply = await post("/api/banks/cancel", "{}");
  expect([reply.status, reply.body]).toEqual([500, "Internal error"]);
});
```

So other errors should return 500 "Internal error". But the doc says "Other errors are not caught." Hmm, but the test expects 500. Let me re-read...

Actually, looking at the test more carefully, it seems like the HTTP server layer might handle the 500. But the test is calling `applyBankRequest` directly in one case:
```
it("applyBankRequest answers 404 to another path", async () => {
  await expect(applyBankRequest(banks, "/api/banks/other", "{}")).resolves.toEqual({ status: 404, body: "Not found" });
});
```

So `applyBankRequest` returns a `BankReply` object with status and body. 

The function needs to return a `BankReply` type with status and body fields. Looking at the test cases, when there's an unexpected error during bank operations, I should return status 500 with "Internal error" as the body. For BankError instances, I need to extract their status and message fields directly.

The implementation checks the path first—if it's "/api/banks", return the current bank state. For POST paths, I validate the input by parsing JSON and checking it against the empty object schema, returning 400 if either fails. Then I route to the appropriate bank operation based on the path.

For each route, I execute the corresponding bank method and wrap the result in a response. If a BankError is thrown, I return its status and message; otherwise, I catch any other errors and return a 500 status. Any unrecognized path returns a 404 response.

Looking at the test cases, I see that POST routes like `/api/banks/connect`, `/api/banks/cancel`, and `/api/banks/sync` all expect a 400 status with "Invalid input" when the body doesn't validate as an empty object. The test also verifies that these routes accept various invalid inputs like empty strings, secrets, arrays, null values, and non-empty objects.

For valid requests with `{}` as the body, the routes should call the corresponding bank methods: `connect()` for the connect endpoint, `cancel()` for cancel, and `sync({ refresh: true })` for sync. BankErrors thrown during these operations should return their status and message directly, while other errors should return a 500 status with "Internal error". The `/api/banks` endpoint returns the current state, and any unrecognized paths return 404.

I also need to handle the case where `JSON.parse(text)` fails—this should result in a 400 "Invalid input" error since the POST routes expect valid JSON input.

For the sync endpoint specifically, the test shows it should call `sync({ refresh: true })` regardless of what's in the parsed body, as long as validation passes. The input validation just needs to confirm the body is a valid empty object `{}`.

I need to handle the case where `text` might be empty or invalid JSON. If `JSON.parse` fails, I should return a 400 error. Then I parse the text and validate it against the schema, returning 400 if validation fails. For the sync endpoint, I ignore the parsed value and always pass `{ refresh: true }` to the sync method.

Looking at the error handling, `BankError` extends `Error` so `instanceof Error` will catch it. I need to check for `BankError` specifically first to extract its status and message, then handle any other errors as 500 responses.

For the POST routes, I need to validate that text is valid JSON and that the parsed result is an empty object `{}`. The `chatEmptyInput.safeParse` function returns `{ success: true, data: {} }` for valid input or `{ success: false }` for invalid input, so I check the `success` property to determine if validation passed.

If parsing fails or validation fails, I return a 400 error. Then I route based on the path: `/api/banks/connect` calls `banks.connect()`, `/api/banks/cancel` calls `banks.cancel()`, and `/api/banks/sync` calls `banks.sync({ refresh: true })`.

For each operation, I wrap the result in a response object and catch any `BankError` exceptions to return their status and message, or a 500 error for other failures. Any unrecognized path returns a 404 response.

Looking at the test cases, I see that `applyBankRequest` needs to handle direct calls with various paths, and the mock banks object has the necessary methods like `state()`, `connect()`, `cancel()`, and `sync()` already implemented.

The POST routes require input validation - they need to reject bodies that aren't empty objects, including strings, arrays, null values, and objects with properties. The sync endpoint specifically should call `sync({ refresh: true })` when given valid input.

For error handling, BankError instances should return their status code and message, while other errors should return a 500 status with "Internal error". Any unrecognized path returns 404.

I need to validate the request by checking if the text is valid JSON and matches the empty object schema before routing to the appropriate bank operation. If validation fails or the path doesn't match any route, I return the corresponding error status. For each route, I execute the bank method and wrap the response, catching any BankError to return its specific status and message.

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
    5  import { categorySchema, chartFields, checkChartFields } from "./schemas.ts";
    6  
    7  const date = z.iso.date();
    8  const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
    9  
   10  const fromNotAfterTo = (value: { from?: string; to?: string }) =>
   11    value.from === undefined || value.to === undefined || value.from <= value.to;
   12  const FROM_AFTER_TO = { path: ["from"], message: "from must not be later than to" };
   13  
   14  export const accountsInput = z.strictObject({});
   15  
   16  export const transactionsInput = z
   17    .strictObject({
   18      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   19      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   20      accountId: z.string().min(1).max(200).optional().describe("An account id from get_accounts"),
   21      category: z.union([z.literal("unlabeled"), categorySchema]).optional().describe('A category name from get_categories, or "unlabeled"'),
   22      search: z.string().min(1).max(100).optional().describe("Words to find in the merchant or description"),
   23      limit: z.int().min(1).max(100).default(25),
   24      offset: z.int().min(0).max(1_000_000).default(0),
   25    })
   26    .refine(fromNotAfterTo, FROM_AFTER_TO);
   27  
   28  export const categoriesInput = z.strictObject({
   29    merchant: z.string().min(1).max(240).optional().describe("Only the user's choices for this merchant, copied exactly"),
   30  });
   31  
   32  export const cashFlowInput = z.strictObject({
   33    toMonth: month.optional().describe("Newest month to include, YYYY-MM"),
   34    months: z.int().min(1).max(36).default(12),
   35  });
   36  
   37  export const moneyFlowInput = z
   38    .strictObject({
   39      from: date.optional().describe("First date to include, YYYY-MM-DD"),
   40      to: date.optional().describe("Last date to include, YYYY-MM-DD"),
   41      groupBy: z.enum(["category", "merchant"]).default("category").describe("How to group money going out"),
   42      limit: z.int().min(1).max(100).default(20).describe("Most groups to list on each side"),
   43    })
   44    .refine(fromNotAfterTo, FROM_AFTER_TO);
   45  
   46  /** A name that can't be used as an object key without surprises. */
   47  const notProto = (value: string) => value !== "__proto__";
   48  const transactionId = z.string().min(1).max(200).refine(notProto).describe("A transaction id from list_transactions");
   49  const merchant = z.string().min(1).max(240).refine(notProto).describe("A merchant, copied exactly from list_transactions");
   50  const oneLabel = z.strictObject({ transactionId, category: categorySchema });
   51  
   52  export const labelTransactionsInput = z.strictObject({
   53    labels: z
   54      .array(oneLabel)
   55      .min(1)
   56      .max(100)
   57      .refine((items) => new Set(items.map((item) => item.transactionId)).size === items.length, {
   58        message: "Each transactionId may appear only once",
   59      }),
   60  });
   61  export const proposeRuleInput = z.strictObject({ merchant, category: categorySchema });
   62  export const setLabelInput = oneLabel;
   63  /** The name is checked further by addCategory, which can say what is wrong with it. */
   64  export const addCategoryInput = z.strictObject({ name: z.string().min(1).max(200) });
   65  export const proposalIdInput = z.strictObject({ id: z.uuid() });
   66  export const removeRuleInput = z.strictObject({ merchant });
   67  
   68  /** What the dashboard chat's requests carry. */
   69  export const chatSendInput = z.strictObject({ text: z.string().trim().min(1).max(MAX_CHAT_TEXT) });
   70  export const chatEmptyInput = z.strictObject({});
   71  
   7
```

## Turn 3 (tool_calls)

### Thinking

Good, `chatEmptyInput` is `z.strictObject({})`. The `safeParse` method returns `{ success: true, data: {} }` for valid input or `{ success: false }` for invalid input.

Now let me implement the function:

### Tool write_function

```
{"marker":"apply-bank-request","code":"// FACTORY:BEGIN apply-bank-request\n/**\n * Answers one bank route whose method and token have been checked. A 200 body is JSON.stringify of\n * the BankState.\n * - \"/api/banks\": banks.state() (`text` is ignored).\n * - a POST path: JSON.parse(text) fails, or chatEmptyInput.safeParse (it accepts only {}) fails:\n *   400 \"Invalid input\" (never echo any of the input). Then \"/api/banks/connect\": await\n *   banks.connect(); \"/api/banks/cancel\": banks.cancel(); \"/api/banks/sync\":\n *   banks.sync({ refresh: true }).\n * - a BankError thrown or rejected: its status, and its message as the body.\n * - any other path: 404 \"Not found\". Other errors are not caught.\n */\nexport async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {\n  if (path === \"/api/banks\") {\n    return { status: 200, body: JSON.stringify(banks.state()) };\n  }\n\n  if (path === \"/api/banks/connect\" || path === \"/api/banks/cancel\" || path === \"/api/banks/sync\") {\n    let parsed: unknown;\n    try {\n      parsed = JSON.parse(text);\n    } catch {\n      return { status: 400, body: \"Invalid input\" };\n    }\n    const parsedResult = chatEmptyInput.safeParse(parsed);\n    if (!parsedResult.success) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    try {\n      if (path === \"/api/banks/connect\") {\n        return { status: 200, body: JSON.stringify(await banks.connect()) };\n      }\n      if (path === \"/api/banks/cancel\") {\n        return { status: 200, body: JSON.stringify(banks.cancel()) };\n      }\n      // path === \"/api/banks/sync\"\n      return { status: 200, body: JSON.stringify(banks.sync({ refresh: true })) };\n    } catch (error) {\n      if (error instanceof BankError) {\n        return { status: error.status, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}\n// FACTORY:END apply-bank-request\n"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to not include the FACTORY marker lines in my code. Let me write the function without those lines.

### Tool write_function

```
{"code":"/**\n * Answers one bank route whose method and token have been checked. A 200 body is JSON.stringify of\n * the BankState.\n * - \"/api/banks\": banks.state() (`text` is ignored).\n * - a POST path: JSON.parse(text) fails, or chatEmptyInput.safeParse (it accepts only {}) fails:\n *   400 \"Invalid input\" (never echo any of the input). Then \"/api/banks/connect\": await\n *   banks.connect(); \"/api/banks/cancel\": banks.cancel(); \"/api/banks/sync\":\n *   banks.sync({ refresh: true }).\n * - a BankError thrown or rejected: its status, and its message as the body.\n * - any other path: 404 \"Not found\". Other errors are not caught.\n */\nexport async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {\n  if (path === \"/api/banks\") {\n    return { status: 200, body: JSON.stringify(banks.state()) };\n  }\n\n  if (path === \"/api/banks/connect\" || path === \"/api/banks/cancel\" || path === \"/api/banks/sync\") {\n    let parsed: unknown;\n    try {\n      parsed = JSON.parse(text);\n    } catch {\n      return { status: 400, body: \"Invalid input\" };\n    }\n    const parsedResult = chatEmptyInput.safeParse(parsed);\n    if (!parsedResult.success) {\n      return { status: 400, body: \"Invalid input\" };\n    }\n\n    try {\n      if (path === \"/api/banks/connect\") {\n        return { status: 200, body: JSON.stringify(await banks.connect()) };\n      }\n      if (path === \"/api/banks/cancel\") {\n        return { status: 200, body: JSON.stringify(banks.cancel()) };\n      }\n      // path === \"/api/banks/sync\"\n      return { status: 200, body: JSON.stringify(banks.sync({ refresh: true })) };\n    } catch (error) {\n      if (error instanceof BankError) {\n        return { status: error.status, body: error.message };\n      }\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}","marker":"apply-bank-request"}
```

→

```
OK: wrote 47 lines between the apply-bank-request markers; all functions written
```

## Stopped: every marker written
