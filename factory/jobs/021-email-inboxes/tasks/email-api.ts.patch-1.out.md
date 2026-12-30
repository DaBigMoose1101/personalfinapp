# patch email-api.ts.patch-1

target: packages/server/src/email-api.ts
markers: apply-email-request, read-agent-email

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two functions in `packages/server/src/email-api.ts`: `apply-email-request` and `read-agent-email`.

The errors are:
1. `firstIssue` is possibly `undefined` when accessing `firstIssue.path.join(".")`
2. `result.data` is a union type, but `email.connect` expects a specific type, and `result.data.inboxId` doesn't exist on the union.

The fix instructions say:
1. Parse with each schema inside its own branch (so `data` has that schema's type), not one union variable. A local arrow function `invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply` using `error.issues[0]?.path.join(".") ?? ""` builds the 400 reply.
2. Keep the behavior exactly: same statuses and messages.

Let's look at the current code and apply the fixes.

For `apply-email-request`:
Currently, it parses JSON once, then chooses a schema, parses again, and gets a union type for `result.data`.
Instead, I should parse JSON once, then have separate branches for each path, and inside each branch, parse with the specific schema and use `result.data` directly.

Also, I'll create a local `invalid` function to handle validation errors.

Let's rewrite `apply-email-request`:
```ts
export async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {
  if (path === "/api/email") {
    return { status: 200, body: JSON.stringify(email.state()) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {
    const issuePath = error.issues[0]?.path.join(".") ?? "";
    return {
      status: 400,
      body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
    };
  };

  if (path === "/api/email/connect") {
    const result = connectInboxInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.connect(result.data)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  if (path === "/api/email/check") {
    const result = chatEmptyInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(email.check()) };
  }

  if (path === "/api/email/remove") {
    const result = inboxIdInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}
```

Wait, the original code catches `EmailError` for `/api/email/check` as well? No, the original code:
```ts
    try {
      if (path === "/api/email/connect") {
        return { status: 200, body: JSON.stringify(await email.connect(result.data)) };
      }
      if (path === "/api/email/check") {
        return { status: 200, body: JSON.stringify(email.check()) };
      }
      // path === "/api/email/remove"
      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };
    } catch (error) {
      if (error instanceof EmailError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
```
It catches `EmailError` for all three in one try-catch. I should probably keep that structure or split it. The instruction says "Parse with each schema inside its own branch (so `data` has that schema's type)". It doesn't strictly say to split the try-catch, but splitting it might be cleaner. However, to keep behavior exactly the same, I'll keep the try-catch around all three, but that defeats the purpose of separating the branches for type narrowing unless I move the try-catch inside each branch or keep it outside but narrow `result.data` by path. Actually, if I separate the branches, I can put the try-catch inside each, or just keep it outside but use `if (path === ...)` inside. But `result.data` type narrowing won't work across branches if `result` is declared outside.

Let's just put the try-catch inside each branch, or keep it simple:
Actually, the instruction says "Parse with each schema inside its own branch (so `data` has that schema's type), not one union variable."
So I will separate them completely.

Let's rewrite carefully:
```ts
export async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {
  if (path === "/api/email") {
    return { status: 200, body: JSON.stringify(email.state()) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {
    const issuePath = error.issues[0]?.path.join(".") ?? "";
    return { status: 400, body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input" };
  };

  if (path === "/api/email/connect") {
    const result = connectInboxInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.connect(result.data)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  if (path === "/api/email/check") {
    const result = chatEmptyInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(email.check()) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  if (path === "/api/email/remove") {
    const result = inboxIdInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}
```

Wait, `email.check()` might not throw, but the original code wrapped it in the same try-catch. It's fine to wrap it or not, but to be safe I'll keep the try-catch for each. Actually, the original code catches `EmailError` for all. I'll keep it.

Now for `read-agent-email`:
The errors are all `firstIssue` is possibly undefined. I'll apply the same `invalid` helper and separate the branches or just fix the `firstIssue` access. The instruction says to use the `invalid` arrow function.

```ts
export async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {
  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {
    const issuePath = error.issues[0]?.path.join(".") ?? "";
    return { status: 400, body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input" };
  };

  if (path === "/api/agent/email-inboxes") {
    const queryData = parseQuery(query);
    if (queryData === null) return { status: 400, body: "Invalid input" };
    const result = emailInboxesInput.safeParse(queryData);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };
    } catch (error) {
      if (error instanceof EmailError) return { status: 4

### Tool write_function

```
{"marker":"apply-email-request","code":"// FACTORY:BEGIN apply-email-request\n/**\n * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is\n * JSON.stringify of the EmailState.\n * - \"/api/email\": email.state() (`text` is ignored).\n * - POST routes: JSON.parse(text) fails: 400 \"Invalid input\". Then safeParse with\n *   connectInboxInput (\"/connect\"), chatEmptyInput (\"/check\", only {}), inboxIdInput\n *   (\"/remove\"). Failure: 400 `Invalid input: <path of the first issue joined with \".\">`, or\n *   \"Invalid input\" when the path is empty. NEVER any value, unknown key or zod message (the\n *   body holds a password).\n *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).\n * - an EmailError: its status, and its message as the body. Other errors are not caught.\n * - any other path: 404 \"Not found\".\n */\nexport async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {\n  if (path === \"/api/email\") {\n    return { status: 200, body: JSON.stringify(email.state()) };\n  }\n\n  let parsed: unknown;\n  try {\n    parsed = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {\n    const issuePath = error.issues[0]?.path.join(\".\") ?? \"\";\n    return {\n      status: 400,\n      body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n    };\n  };\n\n  if (path === \"/api/email/connect\") {\n    const result = connectInboxInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(await email.connect(result.data)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/email/check\") {\n    const result = chatEmptyInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(email.check()) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/email/remove\") {\n    const result = inboxIdInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}\n// FACTORY:END apply-email-request"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

The tool says to leave the FACTORY marker lines out of the code. I'll remove them and call again.

### Tool write_function

```
{"marker":"apply-email-request","code":"/**\n * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is\n * JSON.stringify of the EmailState.\n * - \"/api/email\": email.state() (`text` is ignored).\n * - POST routes: JSON.parse(text) fails: 400 \"Invalid input\". Then safeParse with\n *   connectInboxInput (\"/connect\"), chatEmptyInput (\"/check\", only {}), inboxIdInput\n *   (\"/remove\"). Failure: 400 `Invalid input: <path of the first issue joined with \".\">`, or\n *   \"Invalid input\" when the path is empty. NEVER any value, unknown key or zod message (the\n *   body holds a password).\n *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).\n * - an EmailError: its status, and its message as the body. Other errors are not caught.\n * - any other path: 404 \"Not found\".\n */\nexport async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {\n  if (path === \"/api/email\") {\n    return { status: 200, body: JSON.stringify(email.state()) };\n  }\n\n  let parsed: unknown;\n  try {\n    parsed = JSON.parse(text);\n  } catch {\n    return { status: 400, body: \"Invalid input\" };\n  }\n\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {\n    const issuePath = error.issues[0]?.path.join(\".\") ?? \"\";\n    return {\n      status: 400,\n      body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n    };\n  };\n\n  if (path === \"/api/email/connect\") {\n    const result = connectInboxInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(await email.connect(result.data)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/email/check\") {\n    const result = chatEmptyInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(email.check()) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/email/remove\") {\n    const result = inboxIdInput.safeParse(parsed);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: error.status, body: error.message };\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}"}
```

→

```
OK: wrote 68 lines between the apply-email-request markers; still to write: read-agent-email
```

## Turn 3 (tool_calls)

### Thinking

Good, the first function is written. Now I need to write the second function `read-agent-email` with the same fix pattern.

### Tool write_function

```
{"marker":"read-agent-email","code":"/**\n * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after\n * \"?\". parseQuery(query) null: 400 \"Invalid input\" (it already turns \"limit\" and \"offset\" into\n * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:\n * 400 \"Invalid input: <path>\" (or \"Invalid input\"), never a value.\n * - \"/api/agent/email-inboxes\": 200, emailInboxesReport(email.state())\n * - \"/api/agent/search-email\": 200, searchEmailReport(await email.search(data), data.offset)\n * - \"/api/agent/read-email\": 200, readEmailReport(await email.read(data))\n * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and\n * 500). Other errors are not caught. Any other path: 404 \"Not found\".\n */\nexport async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {\n  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {\n    const issuePath = error.issues[0]?.path.join(\".\") ?? \"\";\n    return {\n      status: 400,\n      body: issuePath ? `Invalid input: ${issuePath}` : \"Invalid input\",\n    };\n  };\n\n  if (path === \"/api/agent/email-inboxes\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) return { status: 400, body: \"Invalid input\" };\n    const result = emailInboxesInput.safeParse(queryData);\n    if (!result.success) return invalid(result.error);\n    try {\n      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: 400, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/search-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) return { status: 400, body: \"Invalid input\" };\n    const result = searchEmailInput.safeParse(queryData);\n    if (!result.success) return invalid(result.error);\n    try {\n      const page = await email.search(result.data);\n      return { status: 200, body: JSON.stringify(searchEmailReport(page, result.data.offset)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: 400, body: error.message };\n      throw error;\n    }\n  }\n\n  if (path === \"/api/agent/read-email\") {\n    const queryData = parseQuery(query);\n    if (queryData === null) return { status: 400, body: \"Invalid input\" };\n    const result = readEmailInput.safeParse(queryData);\n    if (!result.success) return invalid(result.error);\n    try {\n      const body = await email.read(result.data);\n      return { status: 200, body: JSON.stringify(readEmailReport(body)) };\n    } catch (error) {\n      if (error instanceof EmailError) return { status: 400, body: error.message };\n      throw error;\n    }\n  }\n\n  return { status: 404, body: \"Not found\" };\n}"}
```

→

```
OK: wrote 63 lines between the read-agent-email markers; all functions written
```

## Stopped: every marker written
