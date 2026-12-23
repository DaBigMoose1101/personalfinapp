# patch app-client.patch-1

target: packages/mcp/src/app-client.ts
markers: read-session

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `readSession` function in `packages/mcp/src/app-client.ts`.
The issue is that `readFile` and `JSON.parse` errors are not caught, causing `ENOENT` or `SyntaxError` to escape instead of being converted to `AppError(NOT_RUNNING)`.

The fix is straightforward: wrap the body in a try/catch block and throw `new AppError(NOT_RUNNING)` on any error.

Current code:
```ts
async function readSession(dataDir: string): Promise<AgentSession> {
  const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
  const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    throw new AppError(NOT_RUNNING);
  }
  return parsed.data;
}
```

Fixed code:
```ts
async function readSession(dataDir: string): Promise<AgentSession> {
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new AppError(NOT_RUNNING);
    }
    return parsed.data;
  } catch {
    throw new AppError(NOT_RUNNING);
  }
}
```

Let's verify the file exists and check its contents to ensure I have the exact context, though the brief provides the function to fix.
I will just call `write_function` with the corrected code.
The marker is `read-session`.
The signature and doc comment must be preserved.

```ts
/**
 * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with
 * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,
 * unreadable or invalid: rejects with AppError(NOT_RUNNING).
 */
async function readSession(dataDir: string): Promise<AgentSession> {
  try {
    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), "utf-8");
    const parsed = agentSessionSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      throw new AppError(NOT_RUNNING);
    }
    return parsed.data;
  } catch {
    throw new AppError(NOT_RUNNING);
  }
}
```

Wait, should I read the file first to ensure formatting matches? The prompt says "Keep each signature byte-for-byte... Keep the doc comment as it is." I'll just use the provided code block.

Let's call `write_function`.

### Tool write_function

```
{"marker":"read-session","code":"/**\n * Reads <dataDir>/AGENT_SESSION_NAME, parses it as JSON and validates it with\n * agentSessionSchema. Nothing is cached, so restarting the app needs no agent restart. Missing,\n * unreadable or invalid: rejects with AppError(NOT_RUNNING).\n */\nasync function readSession(dataDir: string): Promise<AgentSession> {\n  try {\n    const raw = await readFile(join(dataDir, AGENT_SESSION_NAME), \"utf-8\");\n    const parsed = agentSessionSchema.safeParse(JSON.parse(raw));\n    if (!parsed.success) {\n      throw new AppError(NOT_RUNNING);\n    }\n    return parsed.data;\n  } catch {\n    throw new AppError(NOT_RUNNING);\n  }\n}"}
```

→

```
OK: wrote 17 lines between the read-session markers; all functions written
```

## Stopped: every marker written
