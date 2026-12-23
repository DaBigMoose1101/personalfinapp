# implement app-client

target: packages/mcp/src/app-client.ts
markers: fetch-report

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure and imports.

### Tool read_file

```
{"path":"packages/mcp/src/app-client.ts"}
```

→

```
    1  // The only way the MCP server reaches the running app.
    2  import { readFile } from "node:fs/promises";
    3  import { join } from "node:path";
    4  import { AGENT_SESSION_NAME, agentSessionSchema } from "@finapp/shared/agent-session";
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
   16  // FACTORY:BEGIN fetch-report
   17  /**
   18   * Asks the running app for one report and resolves to the reply's JSON text, unchanged.
   19   * On every call, reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
   20   * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).
   21   * Requests http://127.0.0.1:<port>/api/agent/<name>?<query> with fetch, the header
   22   * "Authorization: Bearer <token>", redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS).
   23   * The query is built with URLSearchParams from `input`, leaving out undefined values.
   24   * Rejects only with AppError:
   25   * - session file missing, unreadable or invalid: NOT_RUNNING (no request is made);
   26   * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
   27   * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
   28   * - status 401: NOT_RUNNING;
   29   * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
   30   *   contains the token: UNEXPECTED;
   31   * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
   32   * No message ever contains the token or a path of this computer.
   33   */
   34  export async function fetchReport(
   35    dataDir: string,
   36    name: string,
   37    input: Record<string, string | number | undefined>,
   38  ): Promise<string> {
   39    throw new Error("not implemented");
   40  }
   41  // FACTORY:END fetch-report
```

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
    6  import { AppError, fetchReport } from "./app-client.ts";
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
   86    it("says it isn't running when there is no session fil
```

## Turn 2 (tool_calls)

### Thinking

Now let me check the agent-session module to understand the schema:

### Tool grep

```
{"pattern":"agentSessionSchema","path":"packages"}
```

→

```
packages/mcp/src/app-client.ts:4: import { AGENT_SESSION_NAME, agentSessionSchema } from "@finapp/shared/agent-session";
packages/mcp/src/app-client.ts:20: * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).
packages/server/src/main.ts:6: import { AGENT_SESSION_NAME, agentSessionSchema, type AgentSession } from "@finapp/shared/agent-session";
packages/server/src/main.ts:14: schema: agentSessionSchema,
packages/shared/src/agent-inputs.test.ts:3: import { AGENT_SESSION_NAME, agentSessionSchema } from "./agent-session.ts";
packages/shared/src/agent-inputs.test.ts:57: expect(agentSessionSchema.parse(good)).toEqual(good);
packages/shared/src/agent-inputs.test.ts:70: expect(agentSessionSchema.safeParse(value).success).toBe(false);
packages/shared/src/agent-session.ts:6: export const agentSessionSchema = z.strictObject({
packages/shared/src/agent-session.ts:11: export type AgentSession = z.infer<typeof agentSessionSchema>;
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the structure. Let me also check the shared agent-session file:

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

## Turn 4 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement the `fetchReport` function.

Key requirements:
1. Read `<dataDir>/AGENT_SESSION_NAME`, parse as JSON, validate with `agentSessionSchema`
2. If session file missing, unreadable, or invalid → AppError(NOT_RUNNING), no request made
3. Build URL: `http://127.0.0.1:<port>/api/agent/<name>?<query>`
4. Query built with URLSearchParams from `input`, leaving out undefined values
5. Fetch with: header "Authorization: Bearer <token>", redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS)
6. Error handling:
   - Connection fails (fetch or response.text() rejects) → NOT_RUNNING, unless error name is "TimeoutError" → TOO_SLOW
   - Status 401 → NOT_RUNNING
   - Status 400 or 500: reply text cut to 200 chars, but if reply contains token → UNEXPECTED
   - Status 200 with non-JSON body → UNEXPECTED
   - Any other status → UNEXPECTED
7. No message contains token or path
8. Keep try blocks narrow - one around reading session, one around fetch/response.text()

Let me write this carefully:

```ts
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  // Read and validate session
  let session: AgentSession;
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    session = agentSessionSchema.parse(JSON.parse(raw));
  } catch {
    throw new AppError(NOT_RUNNING);
  }

  // Build URL and query
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }

  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;

  // Fetch
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${session.token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status === 401) {
      throw new AppError(NOT_RUNNING);
    }

    if (response.status === 400 || response.status === 500) {
      const text = await response.text();
      if (text.includes(session.token)) {
        throw new AppError(UNEXPECTED);
      }
      throw new AppError(text.slice(0, 200));
    }

    if (response.status !== 200) {
      throw new AppError(UNEXPECTED);
    }

    const text = await response.text();
    try {
      JSON.parse(text);
    } catch {
      throw new AppError(UNEXPECTED);
    }
    return text;
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(TOO_SLOW);
    }
    throw new AppError(NOT_RUNNING);
  }
}
```

Wait, let me re-read the error handling requirements more carefully:

- "the connection fails (fetch or reading the body rejects): NOT_RUNNING; but if that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW"

So in the fetch/response.text() try block, if an error occurs:
- If it's a TimeoutError → TOO_SLOW
- Otherwise → NOT_RUNNING

But we also need to handle specific status codes before reading the body:
- 401 → NOT_RUNNING
- 400 or 500 → read text, check for token, cut to 200 chars
- 200 → read text, validate JSON, return
- Any other status → UNEXPECTED

The tricky part is that we need to keep the try blocks narrow. Let me restructure:

```ts
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  // Read and validate session
  let session: AgentSession;
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    session = agentSessionSchema.parse(JSON.parse(raw));
  } catch {
    throw new AppError(NOT_RUNNING);
  }

  // Build URL and query
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }

  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;

  // Fetch
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${session.token}` },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (response.status === 401) {
      throw new AppError(NOT_RUNNING);
    }

    if (response.status === 400 || response.status === 500) {
      const text = await response.text();
      if (text.includes(session.token)) {
        throw new AppError(UNEXPECTED);
      }
      throw new AppError(text.slice(0, 200));
    }

    if (response.status !== 200) {
      throw new AppError(UNEXPECTED);
    }

    const text = await response.text();
    try {
      JSON.parse(text);
    } catch {
      throw new AppError(UNEXPECTED);
    }
    return text;
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(TOO_SLOW);
    }
    throw new AppError(NOT_RUNNING);
  }
}
```

Wait, there's an issue. When we throw `new AppError(UNEXPECTED)` or `new AppError(text.slice(0, 200))` inside the try block, the catch block will catch it. But we check `if (error instanceof AppError)` first, so it will re-throw it. That's correct.

But wait, there's a subtle issue with the 400/500 case. What if `response.text()` itself fails (e.g., timeout)? Then the error would be caught by the outer catch block. If it's a TimeoutError, it would become TOO_SLOW. That seems correct per the spec: "the connection fails (fetch or reading the body rejects)".

Actually wait, let me re-read: "the connection fails (fetch or reading the body rejects): NOT_RUNNING; but if that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW"

So if response.text() rejects with a TimeoutError, it should be TOO_SLOW. Let me check if this is handled correctly...

In my code, if `response.text()` throws a TimeoutError inside the try block, it will be caught by the outer catch block. The outer catch block checks `if (error instanceof Error && error.name === "TimeoutError")` and throws TOO_SLOW. That's correct.

But what about the 200 case where `response.text()` throws a TimeoutError? Same thing - it would be caught by the outer catch block and become TOO_SLOW. That's correct.

What about the case where response.text() throws a non-TimeoutError? It would be caught and become NOT_RUNNING. That's also correct per the spec.

Now let me think about the redirect case. The test says:
```ts
it("does not follow a redirect", async () => {
  const other = await app(reply(200, "{}"));
  await running((_req, res) => {
    res.writeHead(302, { Location: `http://127.0.0.1:${other.port}/` });
    res.end();
  });
  expect([NOT_RUNNING, UNEXPECTED]).toContain(await failure());
  expect(other.seen).toEqual([]);
});
```

With `redirect: "error"`, fetch will reject with a TypeError when it encounters a redirect. The error name would be something like "TypeError" or "FetchError", not "TimeoutError". So it would be caught by the outer catch block and become NOT_RUNNING. But the test says it could be either NOT_RUNNING or UNEXPECTED.

Actually wait, with `redirect: "error"`, fetch rejects immediately when it sees a redirect, before we even get a response object. So the error would be caught by the outer catch block. The error name would likely be

### Tool write_function

```
{"marker":"fetch-report","code":"// FACTORY:BEGIN fetch-report\n/**\n * Asks the running app for one report and resolves to the reply's JSON text, unchanged.\n * On every call, reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with\n * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).\n * Requests http://127.0.0.1:<port>/api/agent/<name>?<query> with fetch, the header\n * \"Authorization: Bearer <token>\", redirect: \"error\" and signal: AbortSignal.timeout(TIMEOUT_MS).\n * The query is built with URLSearchParams from `input`, leaving out undefined values.\n * Rejects only with AppError:\n * - session file missing, unreadable or invalid: NOT_RUNNING (no request is made);\n * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;\n * - that rejection is a timeout (the error's name is \"TimeoutError\"): TOO_SLOW;\n * - status 401: NOT_RUNNING;\n * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text\n *   contains the token: UNEXPECTED;\n * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.\n * No message ever contains the token or a path of this computer.\n */\nexport async function fetchReport(\n  dataDir: string,\n  name: string,\n  input: Record<string, string | number | undefined>,\n): Promise<string> {\n  // Read and validate session file — keep this try block narrow.\n  let session: AgentSession;\n  try {\n    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), \"utf-8\");\n    session = agentSessionSchema.parse(JSON.parse(raw));\n  } catch {\n    throw new AppError(NOT_RUNNING);\n  }\n\n  // Build query string from `input`, skipping undefined values.\n  const params = new URLSearchParams();\n  for (const [key, value] of Object.entries(input)) {\n    if (value !== undefined) {\n      params.set(key, String(value));\n    }\n  }\n\n  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;\n\n  // Fetch and handle the response — keep this try block narrow.\n  try {\n    const response = await fetch(url, {\n      headers: { Authorization: `Bearer ${session.token}` },\n      redirect: \"error\",\n      signal: AbortSignal.timeout(TIMEOUT_MS),\n    });\n\n    if (response.status === 401) {\n      throw new AppError(NOT_RUNNING);\n    }\n\n    if (response.status === 400 || response.status === 500) {\n      const text = await response.text();\n      if (text.includes(session.token)) {\n        throw new AppError(UNEXPECTED);\n      }\n      throw new AppError(text.slice(0, 200));\n    }\n\n    if (response.status !== 200) {\n      throw new AppError(UNEXPECTED);\n    }\n\n    const text = await response.text();\n    try {\n      JSON.parse(text);\n    } catch {\n      throw new AppError(UNEXPECTED);\n    }\n    return text;\n  } catch (error: unknown) {\n    // Re-throw AppError instances (from status handling) without wrapping.\n    if (error instanceof AppError) {\n      throw error;\n    }\n    // Timeout → TOO_SLOW; everything else → NOT_RUNNING.\n    if (error instanceof Error && error.name === \"TimeoutError\") {\n      throw new AppError(TOO_SLOW);\n    }\n    throw new AppError(NOT_RUNNING);\n  }\n}\n// FACTORY:END fetch-report"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 5 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code.

### Tool write_function

```
{"code":"/**\n * Asks the running app for one report and resolves to the reply's JSON text, unchanged.\n * On every call, reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with\n * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).\n * Requests http://127.0.0.1:<port>/api/agent/<name>?<query> with fetch, the header\n * \"Authorization: Bearer <token>\", redirect: \"error\" and signal: AbortSignal.timeout(TIMEOUT_MS).\n * The query is built with URLSearchParams from `input`, leaving out undefined values.\n * Rejects only with AppError:\n * - session file missing, unreadable or invalid: NOT_RUNNING (no request is made);\n * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;\n * - that rejection is a timeout (the error's name is \"TimeoutError\"): TOO_SLOW;\n * - status 401: NOT_RUNNING;\n * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text\n *   contains the token: UNEXPECTED;\n * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.\n * No message ever contains the token or a path of this computer.\n */\nexport async function fetchReport(\n  dataDir: string,\n  name: string,\n  input: Record<string, string | number | undefined>,\n): Promise<string> {\n  // Read and validate session file — keep this try block narrow.\n  let session: AgentSession;\n  try {\n    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), \"utf-8\");\n    session = agentSessionSchema.parse(JSON.parse(raw));\n  } catch {\n    throw new AppError(NOT_RUNNING);\n  }\n\n  // Build query string from `input`, skipping undefined values.\n  const params = new URLSearchParams();\n  for (const [key, value] of Object.entries(input)) {\n    if (value !== undefined) {\n      params.set(key, String(value));\n    }\n  }\n\n  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;\n\n  // Fetch and handle the response — keep this try block narrow.\n  try {\n    const response = await fetch(url, {\n      headers: { Authorization: `Bearer ${session.token}` },\n      redirect: \"error\",\n      signal: AbortSignal.timeout(TIMEOUT_MS),\n    });\n\n    if (response.status === 401) {\n      throw new AppError(NOT_RUNNING);\n    }\n\n    if (response.status === 400 || response.status === 500) {\n      const text = await response.text();\n      if (text.includes(session.token)) {\n        throw new AppError(UNEXPECTED);\n      }\n      throw new AppError(text.slice(0, 200));\n    }\n\n    if (response.status !== 200) {\n      throw new AppError(UNEXPECTED);\n    }\n\n    const text = await response.text();\n    try {\n      JSON.parse(text);\n    } catch {\n      throw new AppError(UNEXPECTED);\n    }\n    return text;\n  } catch (error: unknown) {\n    // Re-throw AppError instances (from status handling) without wrapping.\n    if (error instanceof AppError) {\n      throw error;\n    }\n    // Timeout → TOO_SLOW; everything else → NOT_RUNNING.\n    if (error instanceof Error && error.name === \"TimeoutError\") {\n      throw new AppError(TOO_SLOW);\n    }\n    throw new AppError(NOT_RUNNING);\n  }\n}","marker":"fetch-report"}
```

→

```
OK: wrote 84 lines between the fetch-report markers; all functions written
```

## Stopped: every marker written
