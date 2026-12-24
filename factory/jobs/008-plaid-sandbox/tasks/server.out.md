# implement server

target: packages/server/src/server.ts
markers: respond-to-banks

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, particularly the `respondToChat` function that I need to model `respondToBanks` after. I'll also need to look at the bank-api.ts file for `BANK_ROUTES` and `applyBankRequest`.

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
    5  import { readAgentReport } from "./agent-api.ts";
    6  import { applyBankRequest, BANK_ROUTES } from "./bank-api.ts";
    7  import type { Banks } from "./banks.ts";
    8  import { applyChange, CHANGE_PATHS } from "./change-api.ts";
    9  import { applyChatRequest, CHAT_ROUTES } from "./chat-api.ts";
   10  import type { Chat } from "./chat.ts";
   11  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
   12  import { readOverview } from "./overview.ts";
   13  import { currentRevision } from "./queue.ts";
   14  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   15  import { DataFileError } from "./storage.ts";
   16  
   17  export type RunningServer = {
   18    host: string;
   19    port: number;
   20    url: string;
   21    close(): Promise<void>;
   22  };
   23  
   24  /**
   25   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   26   * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
   27   * behind /api/chat, and in sandbox mode the banks behind /api/banks.
   28   */
   29  export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat; banks?: Banks };
   30  
   31  const SECURITY_HEADERS = {
   32    "Content-Security-Policy":
   33      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   34    "X-Content-Type-Options": "nosniff",
   35    "Referrer-Policy": "no-referrer",
   36    "Cache-Control": "no-cache",
   37  };
   38  
   39  /** The largest request body a change may send. */
   40  const MAX_BODY_BYTES = 256 * 1024;
   41  
   42  const TEXT_PLAIN = "text/plain; charset=utf-8";
   43  const JSON_TYPE = "application/json; charset=utf-8";
   44  
   45  /**
   46   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   47   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   48   * then ends the response with `body`. Never adds CORS headers. No special case for
   49   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   50   */
   51  function respond(
   52    res: ServerResponse,
   53    status: number,
   54    contentType: string,
   55    body: string | Buffer,
   56    extraHeaders: Record<string, string> = {},
   57  ): void {
   58    const headers = {
   59      ...SECURITY_HEADERS,
   60      "Content-Type": contentType,
   61      "Content-Length": Buffer.byteLength(body),
   62      ...extraHeaders,
   63    };
   64    res.writeHead(status, headers);
   65    res.end(body);
   66  }
   67  
   68  /**
   69   * Answers one /api request that has already passed the Host, Origin and method checks. `path`
   70   * is the request path without its query: "/api" or starting with "/api/". `query` is the text
   71   * after the first "?" of the request URL, or "". Cases, in order:
   72   * - `api` is undefined: 404 "Not found".
   73   * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
   74   *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
   75   *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
   76   * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
   77   *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
   78   * - `path` is not exactly "/api/overview": 404 "Not found".
   79   * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
   80   * For both reports and the overview: a rejection with a DataFileError gives 500 with that
   81   * error's message; any other fai
```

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
   28    if (path === "/api/banks") {
   29      return { status: 200, body: JSON.stringify(banks.state()) };
   30    }
   31  
   32    if (path === "/api/banks/connect" || path === "/api/banks/cancel" || path === "/api/banks/sync") {
   33      let parsed: unknown;
   34      try {
   35        parsed = JSON.parse(text);
   36      } catch {
   37        return { status: 400, body: "Invalid input" };
   38      }
   39      const parsedResult = chatEmptyInput.safeParse(parsed);
   40      if (!parsedResult.success) {
   41        return { status: 400, body: "Invalid input" };
   42      }
   43  
   44      try {
   45        if (path === "/api/banks/connect") {
   46          return { status: 200, body: JSON.stringify(await banks.connect()) };
   47        }
   48        if (path === "/api/banks/cancel") {
   49          return { status: 200, body: JSON.stringify(banks.cancel()) };
   50        }
   51        // path === "/api/banks/sync"
   52        return { status: 200, body: JSON.stringify(banks.sync({ refresh: true })) };
   53      } catch (error) {
   54        if (error instanceof BankError) {
   55          return { status: error.status, body: error.message };
   56        }
   57        throw error;
   58      }
   59    }
   60  
   61    return { status: 404, body: "Not found" };
   62  }
   63  // FACTORY:END apply-bank-request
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

Now I have a clear picture. Let me analyze the `respondToChat` function (lines 267-326) and the `respondToBanks` stub to understand what I need to implement.

Looking at `respondToChat`:
1. Checks method against `CHAT_ROUTES` - if GET route, accepts GET/HEAD; if POST route, accepts POST only. Returns 405 with appropriate Allow header.
2. Checks if `api` is undefined - 404 "Not found"
3. Checks authorization against `api.token` (not agent token) - 401 "Unauthorized"
4. Checks if `api.chat` is undefined - 404 "Not found"
5. For POST routes, reads body with `readBody(req, MAX_BODY_BYTES)`, null gives 413
6. Calls `applyChatRequest(api.chat, path, body)` and replies with its status/body
7. Any failure: 500 "Internal error"
8. Every reply has "Cache-Control": "no-store"

For `respondToBanks`, the brief says:
- Same order, limits, headers and error forms as respondToChat
- With BANK_ROUTES, api.banks in place of api.chat
- applyBankRequest(api.banks, path, body): method (405 with Allow "GET, HEAD" or "POST")
- api undefined: 404
- the dashboard token api.token (the agent's is refused): 401
- api.banks undefined: 404 "Not found"
- POST only: readBody(req, MAX_BODY_BYTES), null: 413 "Request too large"
- reply with applyBankRequest's status and body (JSON_TYPE for 200, else TEXT_PLAIN)
- any failure: 500 "Internal error"
- Every reply has "Cache-Control": "no-store"
- Never rejects. Logs nothing.

So the implementation is almost identical to respondToChat but using BANK_ROUTES, api.banks, and applyBankRequest.

Let me write the function:

```typescript
async function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  const method = req.method;
  const routeMethod = BANK_ROUTES.get(path);

  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
      return;
    }
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.banks === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body = "";
  if (routeMethod === "POST") {
    let read: string | null;
    try {
      read = await readBody(req, MAX_BODY_BYTES);
    } catch {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      return;
    }
    if (read === null) {
      respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
      return;
    }
    body = read;
  }

  try {
    const result = await applyBankRequest(api.banks, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}
```

This matches the pattern of `respondToChat` exactly, just replacing:
- `CHAT_ROUTES` → `BANK_ROUTES`
- `api.chat` → `api.banks`
- `applyChatRequest` → `applyBankRequest`

Let me verify against the test cases:
1. "answers with the state, no-store" - GET /api/banks should return 200 with JSON
2. "refuses the agent's token" - uses api.token, not agentToken
3. "refuses a wrong Host or Origin" - this is handled in handleRequest, not here
4. "refuses another method" - 405 with correct Allow header
5. "is 404 in sample mode" - api.banks undefined → 404
6. "syncs with a refresh" - POST /api/banks/sync with "{}"
7. "wants an empty object" - POST routes validate body (handled by applyBankRequest)
8. "answers 413 to a body over 256 KB" - readBody returns null → 413
9. "answers %s with the message" - BankError propagation
10. "answers 500 without details" - other errors → 500

All looks correct. Let me write the function.

### Tool write_function

```
{"marker":"respond-to-banks","code":"// FACTORY:BEGIN respond-to-banks\n/**\n * Answers a request to one of BANK_ROUTES that has passed the Host and Origin checks, exactly like\n * respondToChat above (same order, limits, headers and error forms), with BANK_ROUTES, api.banks in\n * place of api.chat, and applyBankRequest(api.banks, path, body): method (405 with Allow \"GET, HEAD\"\n * or \"POST\"); api undefined: 404; the dashboard token api.token (the agent's is refused): 401;\n * api.banks undefined: 404 \"Not found\"; POST only: readBody(req, MAX_BODY_BYTES), null: 413\n * \"Request too large\"; reply with applyBankRequest's status and body (JSON_TYPE for 200, else\n * TEXT_PLAIN); any failure: 500 \"Internal error\". Every reply has \"Cache-Control\": \"no-store\".\n * Never rejects. Logs nothing.\n */\nasync function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {\n  const method = req.method;\n  const routeMethod = BANK_ROUTES.get(path);\n\n  if (routeMethod === \"GET\") {\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  } else if (routeMethod === \"POST\") {\n    if (method !== \"POST\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.banks === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let body = \"\";\n  if (routeMethod === \"POST\") {\n    let read: string | null;\n    try {\n      read = await readBody(req, MAX_BODY_BYTES);\n    } catch {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    if (read === null) {\n      respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    body = read;\n  }\n\n  try {\n    const result = await applyBankRequest(api.banks, path, body);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}\n// FACTORY:END respond-to-banks"}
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
{"marker":"respond-to-banks","code":"/**\n * Answers a request to one of BANK_ROUTES that has passed the Host and Origin checks, exactly like\n * respondToChat above (same order, limits, headers and error forms), with BANK_ROUTES, api.banks in\n * place of api.chat, and applyBankRequest(api.banks, path, body): method (405 with Allow \"GET, HEAD\"\n * or \"POST\"); api undefined: 404; the dashboard token api.token (the agent's is refused): 401;\n * api.banks undefined: 404 \"Not found\"; POST only: readBody(req, MAX_BODY_BYTES), null: 413\n * \"Request too large\"; reply with applyBankRequest's status and body (JSON_TYPE for 200, else\n * TEXT_PLAIN); any failure: 500 \"Internal error\". Every reply has \"Cache-Control\": \"no-store\".\n * Never rejects. Logs nothing.\n */\nasync function respondToBanks(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {\n  const method = req.method;\n  const routeMethod = BANK_ROUTES.get(path);\n\n  if (routeMethod === \"GET\") {\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  } else if (routeMethod === \"POST\") {\n    if (method !== \"POST\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.banks === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let body = \"\";\n  if (routeMethod === \"POST\") {\n    let read: string | null;\n    try {\n      read = await readBody(req, MAX_BODY_BYTES);\n    } catch {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    if (read === null) {\n      respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    body = read;\n  }\n\n  try {\n    const result = await applyBankRequest(api.banks, path, body);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}"}
```

→

```
OK: wrote 65 lines between the respond-to-banks markers; all functions written
```

## Stopped: every marker written
