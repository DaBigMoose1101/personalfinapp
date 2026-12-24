# implement server

target: packages/server/src/server.ts
markers: respond-to-chat

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the relevant files to understand the context and helpers available.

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
    6  import { applyChange, CHANGE_PATHS } from "./change-api.ts";
    7  import { applyChatRequest, CHAT_ROUTES } from "./chat-api.ts";
    8  import type { Chat } from "./chat.ts";
    9  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
   10  import { readOverview } from "./overview.ts";
   11  import { currentRevision } from "./queue.ts";
   12  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   13  import { DataFileError } from "./storage.ts";
   14  
   15  export type RunningServer = {
   16    host: string;
   17    port: number;
   18    url: string;
   19    close(): Promise<void>;
   20  };
   21  
   22  /**
   23   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   24   * read, optionally the agent's token, which opens only /api/agent/, and optionally the chat
   25   * behind /api/chat.
   26   */
   27  export type ApiOptions = { token: string; dir: string; agentToken?: string; chat?: Chat };
   28  
   29  const SECURITY_HEADERS = {
   30    "Content-Security-Policy":
   31      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   32    "X-Content-Type-Options": "nosniff",
   33    "Referrer-Policy": "no-referrer",
   34    "Cache-Control": "no-cache",
   35  };
   36  
   37  /** The largest request body a change may send. */
   38  const MAX_BODY_BYTES = 256 * 1024;
   39  
   40  const TEXT_PLAIN = "text/plain; charset=utf-8";
   41  const JSON_TYPE = "application/json; charset=utf-8";
   42  
   43  /**
   44   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   45   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   46   * then ends the response with `body`. Never adds CORS headers. No special case for
   47   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   48   */
   49  function respond(
   50    res: ServerResponse,
   51    status: number,
   52    contentType: string,
   53    body: string | Buffer,
   54    extraHeaders: Record<string, string> = {},
   55  ): void {
   56    const headers = {
   57      ...SECURITY_HEADERS,
   58      "Content-Type": contentType,
   59      "Content-Length": Buffer.byteLength(body),
   60      ...extraHeaders,
   61    };
   62    res.writeHead(status, headers);
   63    res.end(body);
   64  }
   65  
   66  /**
   67   * Answers one /api request that has already passed the Host, Origin and method checks. `path`
   68   * is the request path without its query: "/api" or starting with "/api/". `query` is the text
   69   * after the first "?" of the request URL, or "". Cases, in order:
   70   * - `api` is undefined: 404 "Not found".
   71   * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
   72   *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
   73   *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
   74   * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
   75   *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
   76   * - `path` is not exactly "/api/overview": 404 "Not found".
   77   * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
   78   * For both reports and the overview: a rejection with a DataFileError gives 500 with that
   79   * error's message; any other failure 500 "Internal error".
   80   * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
   81   * the extra header "Cache-Control": "no-sto
```

### Tool read_file

```
{"path":"packages/server/src/chat-api.ts"}
```

→

```
    1  // The chat routes' work, apart from HTTP.
    2  import { chatEmptyInput, chatSendInput } from "@finapp/shared/agent-inputs";
    3  import { ChatError, type Chat } from "./chat.ts";
    4  
    5  export type ChatReply = { status: 200 | 400 | 404 | 409; body: string };
    6  
    7  /** The chat routes and the one method each accepts (GET includes HEAD). */
    8  export const CHAT_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
    9    ["/api/chat", "GET"],
   10    ["/api/chat/send", "POST"],
   11    ["/api/chat/stop", "POST"],
   12    ["/api/chat/new", "POST"],
   13  ]);
   14  
   15  // FACTORY:BEGIN apply-chat
   16  /**
   17   * Answers one chat route whose method and token have been checked. A 200 body is
   18   * JSON.stringify of the ChatState.
   19   * - "/api/chat": chat.state() (`text` is ignored).
   20   * - a POST path: JSON.parse(text) fails: 400 "Invalid input". Then
   21   *   "/api/chat/send": chatSendInput.safeParse; failure: 400 "Invalid input: <first issue's path
   22   *   joined with '.'>", or "Invalid input" if that path is empty; never include a value, an
   23   *   unknown key or the zod message. Success: chat.send(data.text).
   24   *   "/api/chat/stop" and "/api/chat/new": chatEmptyInput.safeParse, failure as above; success:
   25   *   chat.stop(), or await chat.reset().
   26   * - a ChatError thrown by the chat: its status, and its message as the body.
   27   * - any other path: 404 "Not found". Other errors are not caught.
   28   */
   29  export async function applyChatRequest(chat: Chat, path: string, text: string): Promise<ChatReply> {
   30    if (path === "/api/chat") {
   31      return { status: 200, body: JSON.stringify(chat.state()) };
   32    }
   33  
   34    let data: unknown;
   35    try {
   36      data = JSON.parse(text);
   37    } catch {
   38      return { status: 400, body: "Invalid input" };
   39    }
   40  
   41    const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChatReply => {
   42      const issue = error?.issues[0];
   43      const pathStr = issue?.path ? issue.path.join(".") : "";
   44      return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
   45    };
   46  
   47    if (path === "/api/chat/send") {
   48      const result = chatSendInput.safeParse(data);
   49      if (!result.success) return invalid(result.error);
   50      return { status: 200, body: JSON.stringify(chat.send(data.text)) };
   51    }
   52    if (path === "/api/chat/stop") {
   53      const result = chatEmptyInput.safeParse(data);
   54      if (!result.success) return invalid(result.error);
   55      return { status: 200, body: JSON.stringify(chat.stop()) };
   56    }
   57    if (path === "/api/chat/new") {
   58      const result = chatEmptyInput.safeParse(data);
   59      if (!result.success) return invalid(result.error);
   60      return { status: 200, body: JSON.stringify(await chat.reset()) };
   61    }
   62  
   63    return { status: 404, body: "Not found" };
   64  }
   65  // FACTORY:END apply-chat
```

### Tool read_file

```
{"path":"packages/server/src/guard.ts"}
```

→

```
    1  import { createHash, timingSafeEqual } from "node:crypto";
    2  
    3  /**
    4   * Checks a request's Host header. True only if it is exactly "127.0.0.1:<port>" or
    5   * "localhost:<port>", ignoring letter case. False for a missing header, no port, the
    6   * wrong port, surrounding spaces, or lookalikes such as "localhost:4827.evil.com".
    7   */
    8  export function isAllowedHost(host: string | undefined, port: number): boolean {
    9    if (typeof host !== "string") return false;
   10  
   11    const lower = host.toLowerCase();
   12    const expected1 = "127.0.0.1:" + port;
   13    const expected2 = "localhost:" + port;
   14  
   15    return lower === expected1 || lower === expected2;
   16  }
   17  
   18  /**
   19   * Checks a request's Origin header. `undefined` is true, since ordinary navigation
   20   * sends no Origin. Otherwise true only if it is exactly "http://127.0.0.1:<port>" or
   21   * "http://localhost:<port>" (case-sensitive). "null", "" and https: origins are false.
   22   */
   23  export function isAllowedOrigin(origin: string | undefined, port: number): boolean {
   24    if (origin === undefined) return true;
   25  
   26    const expected1 = "http://127.0.0.1:" + port;
   27    const expected2 = "http://localhost:" + port;
   28  
   29    return origin === expected1 || origin === expected2;
   30  }
   31  
   32  /**
   33   * Checks a request's Authorization header. True only if it is exactly "Bearer <token>"
   34   * (case-sensitive, one space, nothing before or after). Compares the SHA-256 digests of the
   35   * header and of "Bearer <token>" with timingSafeEqual, so timing reveals nothing about the token.
   36   * False for a missing header, and always false if `token` is empty. Never throws.
   37   */
   38  export function isAllowedToken(authorization: string | undefined, token: string): boolean {
   39    try {
   40      if (token.length === 0 || typeof authorization !== "string") return false;
   41  
   42      const expected = "Bearer " + token;
   43  
   44      const hash1 = createHash("sha256").update(authorization).digest();
   45      const hash2 = createHash("sha256").update(expected).digest();
   46  
   47      return timingSafeEqual(hash1, hash2);
   48    } catch {
   49      return false;
   50    }
   51  }
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/server/src/chat-http.test.ts"}
```

→

```
    1  // AC10: the four chat routes, with a hand-made chat.
    2  import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
    3  import { request, type IncomingHttpHeaders } from "node:http";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import type { ChatState } from "@finapp/shared/chat";
    7  import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { applyChatRequest } from "./chat-api.ts";
    9  import { ChatError, type Chat } from "./chat.ts";
   10  import { startServer, type RunningServer } from "./server.ts";
   11  
   12  const TOKEN = "a1".repeat(32);
   13  const AGENT_TOKEN = "b2".repeat(32);
   14  const STATE: ChatState = { status: "working", messages: [{ role: "user", text: "é" }], error: null };
   15  
   16  const chat = {
   17    state: vi.fn(() => STATE),
   18    send: vi.fn((_text: string) => STATE),
   19    stop: vi.fn(() => STATE),
   20    reset: vi.fn(async () => STATE),
   21    close: vi.fn(async () => {}),
   22  } satisfies Chat;
   23  
   24  let base: string;
   25  let server: RunningServer;
   26  let bare: RunningServer;
   27  
   28  beforeAll(async () => {
   29    base = await mkdtemp(join(tmpdir(), "finapp-chat-http-"));
   30    await mkdir(join(base, "dist"));
   31    await writeFile(join(base, "dist", "index.html"), "x");
   32    const webRoot = join(base, "dist");
   33    server = await startServer({ port: 0, webRoot, api: { token: TOKEN, agentToken: AGENT_TOKEN, dir: base, chat } });
   34    bare = await startServer({ port: 0, webRoot, api: { token: TOKEN, dir: base } });
   35  });
   36  afterAll(async () => {
   37    await server.close();
   38    await bare.close();
   39    await rm(base, { recursive: true, force: true });
   40  });
   41  beforeEach(() => vi.clearAllMocks());
   42  
   43  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   44  function call(
   45    path: string,
   46    options: { method?: string; token?: string | null; body?: string; headers?: Record<string, string>; on?: RunningServer } = {},
   47  ): Promise<Reply> {
   48    const token = options.token === undefined ? TOKEN : options.token;
   49    const headers = { ...(token === null ? {} : { Authorization: `Bearer ${token}` }), ...options.headers };
   50    return new Promise((done, fail) => {
   51      const req = request(
   52        { host: "127.0.0.1", port: (options.on ?? server).port, path, method: options.method ?? "GET", headers, agent: false },
   53        (res) => {
   54          const chunks: Buffer[] = [];
   55          res.on("data", (c: Buffer) => chunks.push(c));
   56          res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
   57        },
   58      );
   59      req.on("error", fail);
   60      req.end(options.body);
   61    });
   62  }
   63  const post = (path: string, body: unknown, options = {}) =>
   64    call(path, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), ...options });
   65  
   66  const ROUTES = [
   67    ["GET", "/api/chat", undefined],
   68    ["POST", "/api/chat/send", { text: "hi" }],
   69    ["POST", "/api/chat/stop", {}],
   70    ["POST", "/api/chat/new", {}],
   71  ] as const;
   72  const nothingCalled = () => {
   73    for (const fn of [chat.state, chat.send, chat.stop, chat.reset]) expect(fn).not.toHaveBeenCalled();
   74  };
   75  
   76  describe.each(ROUTES)("%s %s", (method, path, body) => {
   77    const options = { method, body: body === undefined ? undefined : JSON.stringify(body) };
   78  
   79    it("answers with the state, no-store", async () => {
   80      const reply = await call(path, options);
   81      expect(reply.status).toBe(200);
   82      expect(JSON.parse(reply.body)).toEqual(STATE);
   83      expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
```

## Turn 3 (tool_calls)

### Thinking

Now I have a good understanding of the code. Let me analyze the requirements for `respondToChat`:

1. **Method check**: GET routes accept GET and HEAD, POST routes only POST. Otherwise 405 "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST".
2. **api undefined**: 404 "Not found"
3. **Authorization**: must pass `isAllowedToken` with `api.token` (the dashboard's; the agent's token is refused). Otherwise 401 "Unauthorized".
4. **api.chat undefined**: 404 "Not found"
5. **POST route body**: read body with `readBody(req, MAX_BODY_BYTES)`. null: 413 "Request too large". GET route passes "" on.
6. **applyChatRequest**: reply with its status and body, JSON_TYPE for 200, TEXT_PLAIN otherwise.
7. **Any failure**: 500 "Internal error"
8. Never rejects. Logs nothing.

Key differences from `respondToChange`:
- Method check comes FIRST (before api check)
- Only uses `api.token` (not agent token)
- For POST routes, read body; GET routes pass "" on
- Calls `applyChatRequest(api.chat, path, body)`

Let me also check how `CHAT_ROUTES` is structured:
- "/api/chat" -> "GET"
- "/api/chat/send" -> "POST"
- "/api/chat/stop" -> "POST"
- "/api/chat/new" -> "POST"

Now let me write the function:

```ts
async function respondToChat(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  // Method check first
  const method = req.method;
  const routeMethod = CHAT_ROUTES.get(path);
  
  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { 
        Allow: "GET, HEAD",
        "Cache-Control": "no-store" 
      });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { 
        Allow: "POST",
        "Cache-Control": "no-store" 
      });
      return;
    }
  }
  
  // api undefined check
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }
```

I need to validate the authorization token using `api.token`, then check if `api.chat` exists. For POST requests, I'll read the body with a size limit, returning a 413 error if it exceeds the maximum. Then I'll call `applyChatRequest` with the chat instance, path, and body, responding with the appropriate status and content type. Any errors during execution should result in a 500 response.

Looking at the test expectations, I see the method validation needs to handle both wrong methods and unsupported methods like DELETE, which should return 405 with the correct Allow header. The "404 without a chat" test confirms that when no chat is configured, requests to the same endpoint should return 404 instead of proceeding with the chat logic.

The authorization check must use the dashboard token exclusively—the agent token should be rejected. For the method validation, GET routes need to accept both GET and HEAD requests, while POST routes only accept POST. I should verify whether the path always matches a known route in CHAT_ROUTES or if there are edge cases to handle.

Looking at the implementation, the method check happens before the api check, which aligns with the spec ordering. The doc comment lists the validation sequence as: method validation, then api undefined check, then authorization, then chat undefined check, then body reading for POST routes, then the actual request handling. I need to ensure the response includes the "Cache-Control": "no-store" header and that errors return TEXT_PLAIN content type.

For the authorization step, I'm using only `api.token` as specified, not the agent's token. When a POST route has no body or an empty body, `readBody` returns an empty string, which is what gets passed to `applyChatRequest`. The method validation uses the route's expected method from `CHAT_ROUTES` to determine whether GET/HEAD or POST is allowed.

For the response headers, I need to follow the pattern from `respondToChange` and include "Cache-Control": "no-store" in the extra headers object. The `respond` function merges these with the security headers, so the no-store directive will override the default cache-control setting.

Now I'm implementing the `respondToChat` function itself. It starts by checking the HTTP method against the route's expected method from `CHAT_ROUTES`. If the method doesn't match, it returns a 405 error with the appropriate Allow header. Then it validates that the `api` object is defined, returning 404 if it's not. The function also needs to verify the authorization header against `api.token` before proceeding.

For POST requests, it reads the request body using `readBody`, returning a 413 error if the body exceeds the maximum size. For GET requests, it passes an empty string as the body. Finally, it calls `applyChatRequest` with the chat instance, path, and body, then responds with the result's status and appropriate content type. Any errors during this process result in a 500 response.

I'm verifying the test expectations to ensure the implementation handles token validation correctly—specifically that it rejects null tokens, agent tokens, and wrong tokens with a 401 status.

For the authorization check, I need to use only `api.token` since the spec explicitly states the agent's token should be refused. The `isAllowedToken` function handles undefined and empty strings safely, so passing `req.headers.authorization` and `api.token` directly should work without additional null checks.

I'm checking if there's a type issue with `req.headers.authorization` being `string | undefined` versus what the function expects. Looking at `respondToChange`, it passes `req.headers.authorization` directly without any nullish coalescing, so the function must already handle undefined values properly. The constraint about no `any` unless unavoidable seems fine here since I'm not using `any` at all.

### Reply

Now I have all the context needed. Let me write the `respondToChat` function:

### Tool write_function

```
{"marker":"respond-to-chat","code":"// FACTORY:BEGIN respond-to-chat\n/**\n * Answers a request to one of CHAT_ROUTES that has passed the Host and Origin checks. Every\n * reply is sent with respond() and the extra header \"Cache-Control\": \"no-store\"; errors are\n * TEXT_PLAIN. In order:\n * - the method: a \"GET\" route accepts GET and HEAD, a \"POST\" route only POST. Otherwise 405\n *   \"Method not allowed\" with \"Allow: GET, HEAD\" or \"Allow: POST\";\n * - `api` is undefined: 404 \"Not found\";\n * - req.headers.authorization must pass isAllowedToken with api.token (the dashboard's; the\n *   agent's token is refused): else 401 \"Unauthorized\";\n * - api.chat is undefined: 404 \"Not found\";\n * - for a POST route only, now read the body with readBody(req, MAX_BODY_BYTES); null: 413\n *   \"Request too large\" (a GET route passes \"\" on);\n * - applyChatRequest(api.chat, path, body): reply with its status and body, JSON_TYPE for 200,\n *   TEXT_PLAIN otherwise;\n * - any failure: 500 \"Internal error\".\n * Never rejects. Logs nothing.\n */\nasync function respondToChat(\n  req: IncomingMessage,\n  res: ServerResponse,\n  path: string,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  const method = req.method;\n  const routeMethod = CHAT_ROUTES.get(path);\n\n  if (routeMethod === \"GET\") {\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  } else if (routeMethod === \"POST\") {\n    if (method !== \"POST\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.chat === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let body = \"\";\n  if (routeMethod === \"POST\") {\n    try {\n      body = await readBody(req, MAX_BODY_BYTES);\n    } catch {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    if (body === null) {\n      respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  try {\n    const result = await applyChatRequest(api.chat, path, body);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}\n// FACTORY:END respond-to-chat"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

The function should not include the FACTORY marker lines. Let me remove them.

### Tool write_function

```
{"code":"/**\n * Answers a request to one of CHAT_ROUTES that has passed the Host and Origin checks. Every\n * reply is sent with respond() and the extra header \"Cache-Control\": \"no-store\"; errors are\n * TEXT_PLAIN. In order:\n * - the method: a \"GET\" route accepts GET and HEAD, a \"POST\" route only POST. Otherwise 405\n *   \"Method not allowed\" with \"Allow: GET, HEAD\" or \"Allow: POST\";\n * - `api` is undefined: 404 \"Not found\";\n * - req.headers.authorization must pass isAllowedToken with api.token (the dashboard's; the\n *   agent's token is refused): else 401 \"Unauthorized\";\n * - api.chat is undefined: 404 \"Not found\";\n * - for a POST route only, now read the body with readBody(req, MAX_BODY_BYTES); null: 413\n *   \"Request too large\" (a GET route passes \"\" on);\n * - applyChatRequest(api.chat, path, body): reply with its status and body, JSON_TYPE for 200,\n *   TEXT_PLAIN otherwise;\n * - any failure: 500 \"Internal error\".\n * Never rejects. Logs nothing.\n */\nasync function respondToChat(\n  req: IncomingMessage,\n  res: ServerResponse,\n  path: string,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  const method = req.method;\n  const routeMethod = CHAT_ROUTES.get(path);\n\n  if (routeMethod === \"GET\") {\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  } else if (routeMethod === \"POST\") {\n    if (method !== \"POST\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"POST\", \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(req.headers.authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (api.chat === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  let body = \"\";\n  if (routeMethod === \"POST\") {\n    try {\n      body = await readBody(req, MAX_BODY_BYTES);\n    } catch {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n    if (body === null) {\n      respond(res, 413, TEXT_PLAIN, \"Request too large\", { \"Cache-Control\": \"no-store\" });\n      return;\n    }\n  }\n\n  try {\n    const result = await applyChatRequest(api.chat, path, body);\n    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n    respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n  } catch {\n    respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n  }\n}","marker":"respond-to-chat"}
```

→

```
OK: wrote 75 lines between the respond-to-chat markers; all functions written
```

## Stopped: every marker written
