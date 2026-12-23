target: packages/mcp/src/app-client.ts
markers: fetch-report

## Functions
```ts
/**
 * Asks the running app for one report and resolves to the reply's JSON text, unchanged.
 * On every call, reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema (nothing is cached, so restarting the app needs no agent restart).
 * Requests http://127.0.0.1:<port>/api/agent/<name>?<query> with fetch, the header
 * "Authorization: Bearer <token>", redirect: "error" and signal: AbortSignal.timeout(TIMEOUT_MS).
 * The query is built with URLSearchParams from `input`, leaving out undefined values.
 * Rejects only with AppError:
 * - session file missing, unreadable or invalid: NOT_RUNNING (no request is made);
 * - the connection fails (fetch or reading the body rejects): NOT_RUNNING;
 * - that rejection is a timeout (the error's name is "TimeoutError"): TOO_SLOW;
 * - status 401: NOT_RUNNING;
 * - status 400 or 500: the reply text, cut to at most 200 characters; but if the reply text
 *   contains the token: UNEXPECTED;
 * - status 200 whose body is not valid JSON, and any other status: UNEXPECTED.
 * No message ever contains the token or a path of this computer.
 */
export async function fetchReport(
  dataDir: string,
  name: string,
  input: Record<string, string | number | undefined>,
): Promise<string> {
  throw new Error("not implemented");
}
```

## Context
Top of the file: readFile, join, AGENT_SESSION_NAME, agentSessionSchema (zod: { port, token }), class AppError, NOT_RUNNING, TOO_SLOW, UNEXPECTED, TIMEOUT_MS. Use the global fetch and AbortSignal.timeout.
AbortSignal.timeout rejects fetch, and also response.text(), with an error whose name is "TimeoutError".
Don't let your own AppError be caught and replaced by NOT_RUNNING: keep the try blocks narrow (one around reading the session, one around fetch and response.text()).

## Tests
packages/mcp/src/app-client.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

