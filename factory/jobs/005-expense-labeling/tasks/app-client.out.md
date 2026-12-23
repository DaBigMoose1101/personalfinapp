# implement app-client

target: packages/mcp/src/app-client.ts
markers: read-session, request-app, fetch-report, send-change

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what needs to be done:

1. I need to implement 4 functions in `packages/mcp/src/app-client.ts`:
   - `readSession(dataDir: string): Promise<AgentSession>`
   - `requestApp(session: AgentSession, path: string, init: {...}): Promise<string>`
   - `fetchReport(dataDir: string, name: string, input: Record<string, string | number | undefined>): Promise<string>`
   - `sendChange(dataDir: string, name: string, body: unknown): Promise<string>`

2. The context shows the previous implementation of `fetchReport` which I need to refactor into the new functions.

3. I need to read the target file to see what's already there (imports, types, constants, helpers).

Let me start by reading the target file.

### Tool read_file

```
{"path":"packages/mcp/src/app-client.ts"}
```

→

```
    1  // The only way the MCP server reaches the running app.
    2  import { readFile } from "node:fs/promises";
    3  import { join } from "node:path";
    4  import { AGENT_SESSION_NAME, agentSessionSchema, type AgentSession } from "@finapp/shared/agent-session";
    5  
    6  /** A failure whose message is safe to show the agent. Never holds the token or a path. */
    7  export class AppError extends Error {
    8    override name = "AppError";
    9  }
   10  
   11  const NOT_RUNNING = "Personal Finance isn't running. Run npm start in the project folder, then try again.";
   12  const TOO_SLOW = "Personal Finance took too long to answer. Try again.";
   13  const UNEXPECTED = "Personal Finance gave an unexpected answer.";
   14  const TIMEOUT_MS = 10_000;
   15  
   16  // FACTORY:BEGIN read-session
   17  /**
   18   * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
   19   * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,
   20   * unreadable or invalid: rejects with AppError(NOT_RUNNING).
   21   */
   22  async function readSession(dataDir: string): Promise<AgentSession> {
   23    throw new Error("not implemented");
   24  }
   25  // FACTORY:END read-session
   26  
   27  // FACTORY:BEGIN request-app
   28  /**
   29   * One request to http://127.0.0.1:<session.port>/api/agent/<path> (`path` is a name, perhaps with
   30   * a query) with fetch, using `init` plus the header "Authorization: Bearer <token>" (keeping
   31   * init.headers), redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS). Resolves to the
   32   * reply's JSON text, unchanged. Rejects only with AppError:
   33   * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
   34   * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
   35   * - status 401: NOT_RUNNING;
   36   * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
   37   *   contains the token: UNEXPECTED;
   38   * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
   39   * No message ever contains the token or a path of this computer.
   40   */
   41  async function requestApp(
   42    session: AgentSession,
   43    path: string,
   44    init: { method?: string; headers?: Record<string, string>; body?: string },
   45  ): Promise<string> {
   46    throw new Error("not implemented");
   47  }
   48  // FACTORY:END request-app
   49  
   50  // FACTORY:BEGIN fetch-report
   51  /**
   52   * Asks the running app for one report: readSession(dataDir), then requestApp(session,
   53   * "<name>?<query>", {}). The query is built with URLSearchParams from `input`, leaving out
   54   * undefined values. No request is made without a valid session. Rejects only with AppError.
   55   */
   56  export async function fetchReport(
   57    dataDir: string,
   58    name: string,
   59    input: Record<string, string | number | undefined>,
   60  ): Promise<string> {
   61    throw new Error("not implemented");
   62  }
   63  // FACTORY:END fetch-report
   64  
   65  // FACTORY:BEGIN send-change
   66  /**
   67   * Asks the running app to change something: readSession(dataDir), then requestApp(session, name,
   68   * { method: "POST", headers: { "Content-Type": "application/json" }, body:
   69   * JSON.stringify(body) }). Rejects only with AppError.
   70   */
   71  export async function sendChange(dataDir: string, name: string, body: unknown): Promise<string> {
   72    throw new Error("not implemented");
   73  }
   74  // FACTORY:END send-change
```

### Tool read_file

```
{"path":"packages/shared/src/agent-session.ts"}
```

→

```
    1  // The file the running app leaves in the data directory so the MCP server can find it.
    2  import { z } from "zod";
    3  
    4  export const AGENT_SESSION_NAME = "agent-session.json";
    5  
    6  export const agentSessionSchema = z.strictObject({
    7    port: z.int().min(1).max(65535),
    8    /** The agent token of this launch. It opens only /api/agent/. */
    9    token: z.string().regex(/^[0-9a-f]{64}$/),
   10  });
   11  export type AgentSession = z.infer<typeof agentSessionSchema>;
```

## Turn 2 (tool_calls)

### Thinking

Now let me check the test file to understand what behavior is expected:

### Tool read_file

```
{"path":"packages/mcp/src/app-client.test.ts"}
```

→

```
    1  import { mkdtemp, rm, writeFile } from "node:fs/promises";
    2  import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
    3  import { tmpdir } from "node:os";
    4  import { join } from "node:path";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { AppError, fetchReport, sendChange } from "./app-client.ts";
    7  
    8  const TOKEN = "c3".repeat(32);
    9  const NOT_RUNNING = "Personal Finance isn't running. Run npm start in the project folder, then try again.";
   10  const TOO_SLOW = "Personal Finance took too long to answer. Try again.";
   11  const UNEXPECTED = "Personal Finance gave an unexpected answer.";
   12  
   13  let dir: string;
   14  const servers: Server[] = [];
   15  
   16  beforeEach(async () => {
   17    dir = await mkdtemp(join(tmpdir(), "finapp-client-"));
   18  });
   19  
   20  afterEach(async () => {
   21    vi.restoreAllMocks();
   22    for (const server of servers.splice(0)) {
   23      server.closeAllConnections();
   24      server.close();
   25    }
   26    await rm(dir, { recursive: true, force: true });
   27  });
   28  
   29  type Handler = (req: IncomingMessage, res: ServerResponse) => void;
   30  
   31  /** A stand-in app. Returns its port and the requests it saw. */
   32  async function app(handler: Handler) {
   33    const seen: { url: string; authorization: string | undefined; method: string | undefined }[] = [];
   34    const server = createServer((req, res) => {
   35      seen.push({ url: req.url ?? "", authorization: req.headers.authorization, method: req.method });
   36      handler(req, res);
   37    });
   38    servers.push(server);
   39    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
   40    const { port } = server.address() as { port: number };
   41    return { server, port, seen };
   42  }
   43  
   44  const reply = (status: number, body: string): Handler => (_req, res) => {
   45    res.writeHead(status, { "Content-Type": status === 200 ? "application/json; charset=utf-8" : "text/plain" });
   46    res.end(body);
   47  };
   48  
   49  const session = (value: unknown) =>
   50    writeFile(join(dir, "agent-session.json"), typeof value === "string" ? value : JSON.stringify(value));
   51  
   52  async function running(handler: Handler, token = TOKEN) {
   53    const started = await app(handler);
   54    await session({ port: started.port, token });
   55    return started;
   56  }
   57  
   58  async function failure(input: Record<string, string | number | undefined> = {}): Promise<string> {
   59    const error = await fetchReport(dir, "accounts", input).then(
   60      () => { throw new Error("resolved"); },
   61      (caught: unknown) => caught,
   62    );
   63    expect(error).toBeInstanceOf(AppError);
   64    const { message } = error as AppError;
   65    expect(message).not.toContain(TOKEN);
   66    expect(message).not.toContain(dir);
   67    return message;
   68  }
   69  
   70  describe("fetchReport", () => {
   71    it("sends the token and the defined fields, and resolves to the text", async () => {
   72      const { seen } = await running(reply(200, '{"a":1}'));
   73      const text = await fetchReport(dir, "transactions", {
   74        search: "a&b =c", limit: 5, offset: 0, from: undefined, category: "dining",
   75      });
   76      expect(text).toBe('{"a":1}');
   77      expect(seen).toHaveLength(1);
   78      expect(seen[0]!.method).toBe("GET");
   79      expect(seen[0]!.authorization).toBe(`Bearer ${TOKEN}`);
   80      const url = new URL(seen[0]!.url, "http://x");
   81      expect(url.pathname).toBe("/api/agent/transactions");
   82      expect(Object.fromEntries(url.searchParams)).toEqual({ search: "a&b =c", limit: "5", offset: "0", category: "dining" });
   83      expect(seen[0]!.url).not.toContain(TOKEN);
   84    });
   85  
   86    it("says it isn't running when there is no
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture of what needs to be implemented. Let me analyze each function:

1. **`readSession(dataDir: string): Promise<AgentSession>`**
   - Reads `<dataDir>/AGENT_SESSION_NAME`
   - Parses as JSON and validates with `agentSessionSchema`
   - Rejects with `AppError(NOT_RUNNING)` for missing, unreadable, or invalid

2. **`requestApp(session: AgentSession, path: string, init: {...}): Promise<string>`**
   - Makes a fetch request to `http://127.0.0.1:<session.port>/api/agent/<path>`
   - Uses `init` plus `Authorization: Bearer <token>` header
   - `redirect: "error"` and `signal: AbortSignal.timeout(TIMEOUT_MS)`
   - Error handling:
     - Connection fails (fetch or body read rejects): `NOT_RUNNING`
     - Timeout (error name is "TimeoutError"): `TOO_SLOW`
     - Status 401: `NOT_RUNNING`
     - Status 400 or 500: reply text cut to 200 chars; if reply contains token: `UNEXPECTED`
     - Status 200 with non-JSON body: `UNEXPECTED`
     - Any other status: `UNEXPECTED`

3. **`fetchReport(dataDir: string, name: string, input: Record<string, string | number | undefined>): Promise<string>`**
   - Calls `readSession(dataDir)`, then `requestApp(session, "<name>?<query>", {})`
   - Query built with `URLSearchParams` from `input`, skipping undefined values
   - No request without valid session

4. **`sendChange(dataDir: string, name: string, body: unknown): Promise<string>`**
   - Calls `readSession(dataDir)`, then `requestApp(session, name, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })`
   - Rejects only with `AppError`

Now I'll write the implementations. For `readSession`, I need to read the file, parse and validate the JSON, and throw `AppError(NOT_RUNNING)` on any failure. For `requestApp`, I'm constructing the URL from the session port, making the fetch request with the authorization header and timeout signal, then handling various error cases like timeouts, connection failures, and HTTP status codes.

The `requestApp` function needs to handle 401 errors as `NOT_RUNNING`, 400/500 errors by checking if the response text contains the token (which would indicate `UNEXPECTED`), and other status codes as `UNEXPECTED`. For successful responses, I validate that the body is valid JSON before returning it.

For `fetchReport`, I'm building the session and query parameters first, then making the request with those parameters appended to the name. The `sendChange` function follows a similar pattern but sends a POST request with the body as JSON.

Let me verify the test cases to ensure the implementation handles edge cases correctly. The test shows that query parameters with special characters need to be properly encoded, and undefined values should be filtered out. The function should return the raw text response and validate the Authorization header is set correctly.

For the error handling in `requestApp`, I need to distinguish between connection failures (which should throw NOT_RUNNING) and timeout errors (which should throw TOO_SLOW). The logic checks if the caught error is an AppError instance first, then checks for TimeoutError by name, and finally treats other errors as NOT_RUNNING.

Looking at the test cases, when the server closes connections or the socket is destroyed, the fetch operation itself rejects, which gets caught and re-thrown as NOT_RUNNING. The redirect test shows that 302 responses should also result in NOT_RUNNING rather than following the redirect.

For the `requestApp` function, I'm constructing the URL with the session port and token, then making a fetch request with specific options: no redirects allowed, a timeout signal, and the authorization header. The response handling checks for 401 status codes and throws NOT_RUNNING, while 400 or 500 responses get their text read and truncated to 200 characters.

When the response text contains the session token, I throw UNEXPECTED to prevent token leakage. For 200 status responses, I validate that the body is valid JSON before returning it. Any other status code throws UNEXPECTED. In the catch block, I distinguish between AppError instances (which propagate unchanged), timeout errors (which become TOO_SLOW), and other errors (which become NOT_RUNNING).

Now I need to verify the `init` parameter handling. The function signature accepts `init` with optional `method`, `headers`, and `body` properties. I'm merging the provided `init` with the authorization header, ensuring the token is added while preserving any existing headers from `init`.

For the URL construction, the `path` parameter already includes query strings when needed, so I'm passing it directly to the fetch URL. The `fetchReport` implementation builds the query parameters from the input object, skipping undefined values, and appends them to the path.

The `sendChange` function follows a similar pattern but uses POST with JSON serialization and sets the appropriate content-type header.

Looking at the test cases for `sendChange`, I need to verify the error handling logic matches what's expected. The test shows that a 500 status with a body containing the token should result in UNEXPECTED, while a 500 without the token should propagate the body text. My implementation checks if the response text contains the token before deciding which error to throw, so I need to ensure this logic is correct.

For the redirect test, the mock intercepts `AbortSignal.timeout` to trigger a timeout after 200ms, which means the fetch operation will be aborted before completing. This should result in a TOO_SLOW error being thrown.

The key issue is that when `res.write("{")` is called without calling `res.end()`, the response body never completes. Combined with the abort signal timing out, this causes the fetch to fail with a timeout error. The test expects TOO_SLOW because the abort signal triggers before the body can be fully read.

I need to verify that `AbortSignal.timeout()` is available in the Node.js version being used, and that the error thrown when the signal aborts has the correct `name` property set to "TimeoutError".

Looking at the test expectations, when a timeout occurs, the error's `name` should be "TimeoutError", which my implementation already checks for. The mock in the test replaces `AbortSignal.timeout` to return an immediately-expiring signal, causing the fetch to abort and throw a timeout error that gets caught and re-thrown as TOO_SLOW.

I should also verify the edge cases around the `init` parameter. The spec requires keeping `init.headers` while adding the authorization header, and my implementation handles this by spreading `init.headers` first then overriding with the auth header. For the `fetchReport` function, `init` is passed as an empty object, so there's no conflict. I need to ensure the query string handling is correct for the URL construction. I need to verify the URL construction handles edge cases properly. When `name` is "transactions" and `params` is empty, the query string becomes empty, resulting in `http://127.0.0.1:${port}/api/agent/transactions?` with a trailing question mark. The test expects the pathname to be "/api/agent/transactions" and searchParams to be an empty object, which `URLSearchParams` handles correctly even with that trailing `?`. The implementation should work as intended.

For the `sendChange` function, the body gets stringified to JSON, and since `JSON.stringify` always returns a string, the `body` parameter in `init` will always be a string type. When the body is `undefined`, `JSON.stringify(undefined)` produces `undefined` rather than the string `"undefined"`, so the body parameter might not be included in the request object at all.

I'm ready to write out the implementations now.

### Reply

Now I have all the context I need. Let me implement each function:

### Tool write_function

```
{"marker":"read-session","code":"// FACTORY:BEGIN read-session\n/**\n * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with\n * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,\n * unreadable or invalid: rejects with AppError(NOT_RUNNING).\n */\nasync function readSession(dataDir: string): Promise<AgentSession> {\n  const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), \"utf-8\");\n  const parsed = agentSessionSchema.safeParse(JSON.parse(raw));\n  if (!parsed.success) {\n    throw new AppError(NOT_RUNNING);\n  }\n  return parsed.data;\n}\n// FACTORY:END read-session"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"request-app","code":"// FACTORY:BEGIN request-app\n/**\n * One request to http://127.0.0.1:<session.port>/api/agent/<path> (`path` is a name, perhaps with\n * a query) with fetch, using `init` plus the header \"Authorization: Bearer <token>\" (keeping\n * init.headers), redirect: \"error\" and signal: AbortSignal.timeout(TIMEOUT_MS). Resolves to the\n * reply's JSON text, unchanged. Rejects only with AppError:\n * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;\n * - that rejection is a timeout (the error's name is \"TimeoutError\"): TOO_SLOW;\n * - status 401: NOT_RUNNING;\n * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text\n *   contains the token: UNEXPECTED;\n * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.\n * No message ever contains the token or a path of this computer.\n */\nasync function requestApp(\n  session: AgentSession,\n  path: string,\n  init: { method?: string; headers?: Record<string, string>; body?: string },\n): Promise<string> {\n  const url = `http://127.0.0.1:${session.port}/api/agent/${path}`;\n\n  try {\n    const response = await fetch(url, {\n      ...init,\n      headers: { ...init.headers, Authorization: `Bearer ${session.token}` },\n      redirect: \"error\",\n      signal: AbortSignal.timeout(TIMEOUT_MS),\n    });\n\n    if (response.status === 401) {\n      throw new AppError(NOT_RUNNING);\n    }\n\n    if (response.status === 400 || response.status === 500) {\n      const text = await response.text();\n      if (text.includes(session.token)) {\n        throw new AppError(UNEXPECTED);\n      }\n      throw new AppError(text.slice(0, 200));\n    }\n\n    if (response.status !== 200) {\n      throw new AppError(UNEXPECTED);\n    }\n\n    const text = await response.text();\n    try {\n      JSON.parse(text);\n    } catch {\n      throw new AppError(UNEXPECTED);\n    }\n    return text;\n  } catch (error: unknown) {\n    if (error instanceof AppError) {\n      throw error;\n    }\n    if (error instanceof Error && error.name === \"TimeoutError\") {\n      throw new AppError(TOO_SLOW);\n    }\n    throw new AppError(NOT_RUNNING);\n  }\n}\n// FACTORY:END request-app"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"fetch-report","code":"// FACTORY:BEGIN fetch-report\n/**\n * Asks the running app for one report: readSession(dataDir), then requestApp(session,\n * \"<name>?<query>\", {}). The query is built with URLSearchParams from `input`, leaving out\n * undefined values. No request is made without a valid session. Rejects only with AppError.\n */\nexport async function fetchReport(\n  dataDir: string,\n  name: string,\n  input: Record<string, string | number | undefined>,\n): Promise<string> {\n  const session = await readSession(dataDir);\n\n  const params = new URLSearchParams();\n  for (const [key, value] of Object.entries(input)) {\n    if (value !== undefined) {\n      params.set(key, String(value));\n    }\n  }\n\n  return requestApp(session, `${name}?${params}`, {});\n}\n// FACTORY:END fetch-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"send-change","code":"// FACTORY:BEGIN send-change\n/**\n * Asks the running app to change something: readSession(dataDir), then requestApp(session, name,\n * { method: \"POST\", headers: { \"Content-Type\": \"application/json\" }, body:\n * JSON.stringify(body) }). Rejects only with AppError.\n */\nexport async function sendChange(dataDir: string, name: string, body: unknown): Promise<string> {\n  const session = await readSession(dataDir);\n\n  return requestApp(session, name, {\n    method: \"POST\",\n    headers: { \"Content-Type\": \"application/json\" },\n    body: JSON.stringify(body),\n  });\n}\n// FACTORY:END send-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"read-session","code":"async function readSession(dataDir: string): Promise<AgentSession> {\n  const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), \"utf-8\");\n  const parsed = agentSessionSchema.safeParse(JSON.parse(raw));\n  if (!parsed.success) {\n    throw new AppError(NOT_RUNNING);\n  }\n  return parsed.data;\n}"}
```

→

```
OK: wrote 13 lines between the read-session markers; still to write: request-app, fetch-report, send-change
```

### Tool write_function

```
{"marker":"request-app","code":"async function requestApp(\n  session: AgentSession,\n  path: string,\n  init: { method?: string; headers?: Record<string, string>; body?: string },\n): Promise<string> {\n  const url = `http://127.0.0.1:${session.port}/api/agent/${path}`;\n\n  try {\n    const response = await fetch(url, {\n      ...init,\n      headers: { ...init.headers, Authorization: `Bearer ${session.token}` },\n      redirect: \"error\",\n      signal: AbortSignal.timeout(TIMEOUT_MS),\n    });\n\n    if (response.status === 401) {\n      throw new AppError(NOT_RUNNING);\n    }\n\n    if (response.status === 400 || response.status === 500) {\n      const text = await response.text();\n      if (text.includes(session.token)) {\n        throw new AppError(UNEXPECTED);\n      }\n      throw new AppError(text.slice(0, 200));\n    }\n\n    if (response.status !== 200) {\n      throw new AppError(UNEXPECTED);\n    }\n\n    const text = await response.text();\n    try {\n      JSON.parse(text);\n    } catch {\n      throw new AppError(UNEXPECTED);\n    }\n    return text;\n  } catch (error: unknown) {\n    if (error instanceof AppError) {\n      throw error;\n    }\n    if (error instanceof Error && error.name === \"TimeoutError\") {\n      throw new AppError(TOO_SLOW);\n    }\n    throw new AppError(NOT_RUNNING);\n  }\n}"}
```

→

```
OK: wrote 61 lines between the request-app markers; still to write: fetch-report, send-change
```

### Tool write_function

```
{"marker":"fetch-report","code":"export async function fetchReport(\n  dataDir: string,\n  name: string,\n  input: Record<string, string | number | undefined>,\n): Promise<string> {\n  const session = await readSession(dataDir);\n\n  const params = new URLSearchParams();\n  for (const [key, value] of Object.entries(input)) {\n    if (value !== undefined) {\n      params.set(key, String(value));\n    }\n  }\n\n  return requestApp(session, `${name}?${params}`, {});\n}"}
```

→

```
OK: wrote 21 lines between the fetch-report markers; still to write: send-change
```

### Tool write_function

```
{"marker":"send-change","code":"export async function sendChange(dataDir: string, name: string, body: unknown): Promise<string> {\n  const session = await readSession(dataDir);\n\n  return requestApp(session, name, {\n    method: \"POST\",\n    headers: { \"Content-Type\": \"application/json\" },\n    body: JSON.stringify(body),\n  });\n}"}
```

→

```
OK: wrote 14 lines between the send-change markers; all functions written
```

## Stopped: every marker written
