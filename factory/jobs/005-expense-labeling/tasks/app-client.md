target: packages/mcp/src/app-client.ts
markers: read-session, request-app, fetch-report, send-change

## Functions
```ts
/**
 * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,
 * unreadable or invalid: rejects with AppError(NOT_RUNNING).
 */
async function readSession(dataDir: string): Promise<AgentSession> {
  throw new Error("not implemented");
}
// 
/**
 * One request to http://127.0.0.1:<session.port>/api/agent/<path> (`path` is a name, perhaps with
 * a query) with fetch, using `init` plus the header "Authorization: Bearer <token>" (keeping
 * init.headers), redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS). Resolves to the
 * reply's JSON text, unchanged. Rejects only with AppError:
 * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
 * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
 * - status 401: NOT_RUNNING;
 * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
 *   contains the token: UNEXPECTED;
 * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
 * No message ever contains the token or a path of this computer.
 */
async function requestApp(
  session: AgentSession,
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<string> {
  throw new Error("not implemented");
}
// 
/**
 * Asks the running app for one report: readSession(dataDir), then requestApp(session,
 * "<name>?<query>", {}). The query is built with URLSearchParams from `input`, leaving out
 * undefined values. No request is made without a valid session. Rejects only with AppError.
 */
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  throw new Error("not implemented");
}
// 
/**
 * Asks the running app to change something: readSession(dataDir), then requestApp(session, name,
 * { method: "POST", headers: { "Content-Type": "application/json" }, body:
 * JSON.stringify(body) }). Rejects only with AppError.
 */
export async function sendChange(dataDir: string, name: string, body: unknown): Promise<string> {
  throw new Error("not implemented");
}
// ```

## Context
AppError, NOT_RUNNING, TOO_SLOW, UNEXPECTED, TIMEOUT_MS are in this file. agentSessionSchema, AgentSession, AGENT_SESSION_NAME: packages/shared/src/agent-session.ts. This splits up the previous fetchReport, shown here; keep its narrow try blocks and error handling:
```ts
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  // Read and validate session file — keep this try block narrow.
  let session;
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new AppError(NOT_RUNNING);
    }
    session = parsed.data;
  } catch {
    throw new AppError(NOT_RUNNING);
  }

  // Build query string from `input`, skipping undefined values.
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }

  const url = `http://127.0.0.1:${session.port}/api/agent/${name}?${params}`;

  // Fetch and handle the response — keep this try block narrow.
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
    // Re-throw AppError instances (from status handling) without wrapping.
    if (error instanceof AppError) {
      throw error;
    }
    // Timeout → TOO_SLOW; everything else → NOT_RUNNING.
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new AppError(TOO_SLOW);
    }
    throw new AppError(NOT_RUNNING);
  }
}
```

## Tests
packages/mcp/src/app-client.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

