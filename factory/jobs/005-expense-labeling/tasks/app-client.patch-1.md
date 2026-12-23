target: packages/mcp/src/app-client.ts
markers: read-session

## Functions (current code)
```ts
/**
 * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,
 * unreadable or invalid: rejects with AppError(NOT_RUNNING).
 */
async function readSession(dataDir: string): Promise<AgentSession> {
  const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
  const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new AppError(NOT_RUNNING);
  }
  return parsed.data;
}
```

## Failure
app-client.test.ts "says it isn't running when there is no session file / not json / empty file": the raw ENOENT or SyntaxError escapes.
## Diagnosis
readFile and JSON.parse errors are not caught.
## Fixes
1. Wrap the whole body in try/catch and throw new AppError(NOT_RUNNING) on any failure.

## Context
AppError and NOT_RUNNING are in this file.

## Tests
packages/mcp/src/app-client.test.ts, main.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
