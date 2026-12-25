# implement server

target: packages/server/src/server.ts
markers: respond-to-pdf

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to implement:

1. Target file: `packages/server/src/server.ts`
2. Marker: `respond-to-pdf`
3. Function: `respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void>`

The function needs to:
1. Check if method is POST, if not return 405 "Method not allowed" with "Allow: POST"
2. Check if `api` is undefined, if so return 404 "Not found"
3. Check authorization with `isAllowedToken` using `api.token`, return 401 "Unauthorized" if not allowed
4. Read body bytes with `readBodyBytes(req, MAX_PDF_BYTES)`, return 413 "Request too large" if null
5. Return 200 with JSON_TYPE, `JSON.stringify({ lines: await readPdfLines(bytes) })`
6. Handle ChangeError with its status and message
7. Handle other failures with 500 "Internal error"

Let me first read the target file to understand the existing patterns and available helpers.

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
   14  import { readPdfLines } from "./pdf-text.ts";
   15  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
   16  import { readOverview } from "./overview.ts";
   17  import { currentRevision } from "./queue.ts";
   18  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   19  import { DataFileError } from "./storage.ts";
   20  
   21  export type RunningServer = {
   22    host: string;
   23    port: number;
   24    url: string;
   25    close(): Promise<void>;
   26  };
   27  
   28  /**
   29   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   30   * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
   31   * behind /api/chat, and in sandbox mode the banks behind /api/banks.
   32   */
   33  export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat; banks?: Banks };
   34  
   35  const SECURITY_HEADERS = {
   36    "Content-Security-Policy":
   37      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   38    "X-Content-Type-Options": "nosniff",
   39    "Referrer-Policy": "no-referrer",
   40    "Cache-Control": "no-cache",
   41  };
   42  
   43  /** The largest request body a change may send. */
   44  const MAX_BODY_BYTES = 256 * 1024;
   45  /** The same for /api/import/save, which carries a whole statement's rows. */
   46  const MAX_IMPORT_BODY_BYTES = 2 * 1024 * 1024;
   47  /** The route that reads an uploaded PDF, and the largest file it takes. */
   48  const PDF_PATH = "/api/import/pdf";
   49  const MAX_PDF_BYTES = 10 * 1024 * 1024;
   50  
   51  const TEXT_PLAIN = "text/plain; charset=utf-8";
   52  const JSON_TYPE = "application/json; charset=utf-8";
   53  
   54  /**
   55   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   56   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   57   * then ends the response with `body`. Never adds CORS headers. No special case for
   58   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   59   */
   60  function respond(
   61    res: ServerResponse,
   62    status: number,
   63    contentType: string,
   64    body: string | Buffer,
   65    extraHeaders: Record<string, string> = {},
   66  ): void {
   67    const headers = {
   68      ...SECURITY_HEADERS,
   69      "Content-Type": contentType,
   70      "Content-Length": Buffer.byteLength(body),
   71      ...extraHeaders,
   72    };
   73    res.writeHead(status, headers);
   74    res.end(body);
   75  }
   76  
   77  /**
   78   * Answers GET or HEAD /api/export, after the token check. `query` is the text after "?", or "".
   79   * Every reply is sent with respond() and "Cache-Control": "no-store"; errors are TEXT_PLAIN.
   80   * In order:
   81   * - parseQuery(query) is null (a repeated key or "__proto__"): 400 "Invalid input";
   82   * - exportInput.safeParse of it fails: 400 "Invalid input: <path of the first issue joined with
   83   *   '.'>", or "Invalid input" if that path is empty. Never a value, key name from the request
   84  
```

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

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me analyze the requirements for `respondToPdf`:

1. Check method is POST, if not return 405 "Method not allowed" with "Allow: POST"
2. Check if `api` is undefined, if so return 404 "Not found"
3. Check authorization with `isAllowedToken` using `api.token` (NOT agentToken), return 401 "Unauthorized" if not allowed
4. Read body bytes with `readBodyBytes(req, MAX_PDF_BYTES)`, return 413 "Request too large" if null
5. Return 200 with JSON_TYPE, `JSON.stringify({ lines: await readPdfLines(bytes) })`
6. Handle ChangeError with its status and message
7. Handle other failures with 500 "Internal error"

Looking at the test file:
- Test "the checks of %s" tests that:
  - It needs the dashboard's token (TOKEN), not null and not AGENT
  - It needs the right Host and Origin
  - It needs POST (405 for GET)
  - It replies with cache-control: no-store

- Test "POST /api/import/pdf":
  - "replies with the lines, writing nothing and keeping the revision"
  - "refuses what is not a PDF without echoing it" (400)
  - "takes 10 MiB and no more" (413 for too large)

Now let me implement the function:

```ts
async function respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void> {
  // 1. Method check
  if (req.method !== "POST") {
    respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
    return;
  }

  // 2. API check
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  // 3. Authorization check (using api.token, NOT agentToken)
  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  // 4. Read body bytes
  let bytes: Buffer | null;
  try {
    bytes = await readBodyBytes(req, MAX_PDF_BYTES);
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    return;
  }

  if (bytes === null) {
    respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
    return;
  }

  // 5. Read PDF lines and respond
  try {
    const lines = await readPdfLines(bytes);
    respond(res, 200, JSON_TYPE, JSON.stringify({ lines }), { "Cache-Control": "no-store" });
  } catch (err) {
    if (err instanceof ChangeError) {
      respond(res, err.status, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}
```

This implementation follows the pattern from `respondToChat` and `respondToChange`, handling all the edge cases and error conditions as specified.

### Tool write_function

```
{"marker":"respond-to-pdf","code":"// FACTORY:BEGIN respond-to-pdf\n/**\n * Answers a request to PDF_PATH that has passed the Host and Origin checks. Every reply is sent\n * with respond() and the extra header \"Cache-Control\": \"no-store\"; errors are TEXT_PLAIN. In order:\n * - a method other than POST: 405 \"Method not allowed\" with \"Allow: POST\";\n * - `api` is undefined: 404 \"Not found\";\n * - req.headers.authorization must pass isAllowedToken with api.token (the agent's is refused):\n *   else 401 \"Unauthorized\";\n * - only now readBodyBytes(req, MAX_PDF_BYTES); null: 413 \"Request too large\";\n * - 200, JSON_TYPE, JSON.stringify({ lines: await readPdfLines(bytes) });\n * - a ChangeError: its status and message; any other failure: 500 \"Internal error\".\n * Writes nothing and does not use enqueue. Never rejects. Logs nothing.\n */\nasync function respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void> {\n  if (req.method !== \"POST\") {\n    respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let bytes: Buffer | null;\n  try {\n    bytes = await readBodyBytes(req, MAX_PDF_BYTES);\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (bytes === null) {\n    respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  try {\n    const lines = await readPdfLines(bytes);\n    respond(res, 200, JSON_TYPE, JSON.stringify({ lines }), { \"Cache-Control\": \"no-store\" });\n  } catch (err) {\n    if (err instanceof ChangeError) {\n      respond(res, err.status, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}\n// FACTORY:END respond-to-pdf"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"respond-to-pdf","code":"/**\n * Answers a request to PDF_PATH that has passed the Host and Origin checks. Every reply is sent\n * with respond() and the extra header \"Cache-Control\": \"no-store\"; errors are TEXT_PLAIN. In order:\n * - a method other than POST: 405 \"Method not allowed\" with \"Allow: POST\";\n * - `api` is undefined: 404 \"Not found\";\n * - req.headers.authorization must pass isAllowedToken with api.token (the agent's is refused):\n *   else 401 \"Unauthorized\";\n * - only now readBodyBytes(req, MAX_PDF_BYTES); null: 413 \"Request too large\";\n * - 200, JSON_TYPE, JSON.stringify({ lines: await readPdfLines(bytes) });\n * - a ChangeError: its status and message; any other failure: 500 \"Internal error\".\n * Writes nothing and does not use enqueue. Never rejects. Logs nothing.\n */\nasync function respondToPdf(req: IncomingMessage, res: ServerResponse, api: ApiOptions | undefined): Promise<void> {\n  if (req.method !== \"POST\") {\n    respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let bytes: Buffer | null;\n  try {\n    bytes = await readBodyBytes(req, MAX_PDF_BYTES);\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (bytes === null) {\n    respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  try {\n    const lines = await readPdfLines(bytes);\n    respond(res, 200, JSON_TYPE, JSON.stringify({ lines }), { \"Cache-Control\": \"no-store\" });\n  } catch (err) {\n    if (err instanceof ChangeError) {\n      respond(res, err.status, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}"}
```

→

```
OK: wrote 52 lines between the respond-to-pdf markers; all functions written
```

## Stopped: every marker written
