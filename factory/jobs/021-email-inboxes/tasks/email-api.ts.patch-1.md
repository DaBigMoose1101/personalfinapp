target: packages/server/src/email-api.ts
markers: apply-email-request, read-agent-email

## Current code

```ts
// FACTORY:BEGIN apply-email-request
/**
 * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is
 * JSON.stringify of the EmailState.
 * - "/api/email": email.state() (`text` is ignored).
 * - POST routes: JSON.parse(text) fails: 400 "Invalid input". Then safeParse with
 *   connectInboxInput ("/connect"), chatEmptyInput ("/check", only {}), inboxIdInput
 *   ("/remove"). Failure: 400 `Invalid input: <path of the first issue joined with ".">`, or
 *   "Invalid input" when the path is empty. NEVER any value, unknown key or zod message (the
 *   body holds a password).
 *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).
 * - an EmailError: its status, and its message as the body. Other errors are not caught.
 * - any other path: 404 "Not found".
 */
export async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {
  if (path === "/api/email") {
    return { status: 200, body: JSON.stringify(email.state()) };
  }

  if (path === "/api/email/connect" || path === "/api/email/check" || path === "/api/email/remove") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { status: 400, body: "Invalid input" };
    }

    let schema: typeof connectInboxInput | typeof chatEmptyInput | typeof inboxIdInput;
    if (path === "/api/email/connect") {
      schema = connectInboxInput;
    } else if (path === "/api/email/check") {
      schema = chatEmptyInput;
    } else {
      schema = inboxIdInput;
    }

    const result = schema.safeParse(parsed);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const issuePath = firstIssue.path.join(".");
      return {
        status: 400,
        body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
      };
    }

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
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-email-request

// FACTORY:BEGIN read-agent-email
/**
 * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after
 * "?". parseQuery(query) null: 400 "Invalid input" (it already turns "limit" and "offset" into
 * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:
 * 400 "Invalid input: <path>" (or "Invalid input"), never a value.
 * - "/api/agent/email-inboxes": 200, emailInboxesReport(email.state())
 * - "/api/agent/search-email": 200, searchEmailReport(await email.search(data), data.offset)
 * - "/api/agent/read-email": 200, readEmailReport(await email.read(data))
 * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and
 * 500). Other errors are not caught. Any other path: 404 "Not found".
 */
export async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {
  if (path === "/api/agent/email-inboxes") {
    const queryData = parseQuery(query);
    if (queryData === null) {
      return { status: 400, body: "Invalid input" };
    }

    const result = emailInboxesInput.safeParse(queryData);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const issuePath = firstIssue.path.join(".");
      return {
        status: 400,
        body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
      };
    }

    try {
      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };
    } catch (error) {
      if (error instanceof EmailError) {
        return { status: 400, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/agent/search-email") {
    const queryData = parseQuery(query);
    if (queryData === null) {
      return { status: 400, body: "Invalid input" };
    }

    const result = searchEmailInput.safeParse(queryData);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const issuePath = firstIssue.path.join(".");
      return {
        status: 400,
        body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
      };
    }

    try {
      const page = await email.search(result.data);
      return { status: 200, body: JSON.stringify(searchEmailReport(page, result.data.offset)) };
    } catch (error) {
      if (error instanceof EmailError) {
        return { status: 400, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/agent/read-email") {
    const queryData = parseQuery(query);
    if (queryData === null) {
      return { status: 400, body: "Invalid input" };
    }

    const result = readEmailInput.safeParse(queryData);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const issuePath = firstIssue.path.join(".");
      return {
        status: 400,
        body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
      };
    }

    try {
      const body = await email.read(result.data);
      return { status: 200, body: JSON.stringify(readEmailReport(body)) };
    } catch (error) {
      if (error instanceof EmailError) {
        return { status: 400, body: error.message };
      }
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END read-agent-email
```

## Failures, diagnosis and fixes
Type check errors (the tests pass except as noted; change no behavior):
```
packages/server/src/email-api.ts(171,25): error TS18048: 'firstIssue' is possibly 'undefined'.
    > const issuePath = firstIssue.path.join(".");
packages/server/src/email-api.ts(180,72): error TS2345: Argument of type '{ provider: "gmail" | "icloud" | "yahoo" | "fastmail"; address: string; password: string; } | Record<string, never> | { inboxId: string; }' is not assignable to parameter of type '{ provider: "gmail" | "icloud" | "yahoo" | "fastmail"; address: string; password: string; }'.
    > return { status: 200, body: JSON.stringify(await email.connect(result.data)) };
packages/server/src/email-api.ts(186,81): error TS2339: Property 'inboxId' does not exist on type '{ provider: "gmail" | "icloud" | "yahoo" | "fastmail"; address: string; password: string; } | Record<string, never> | { inboxId: string; }'.
    > return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };
packages/server/src/email-api.ts(221,25): error TS18048: 'firstIssue' is possibly 'undefined'.
    > const issuePath = firstIssue.path.join(".");
packages/server/src/email-api.ts(247,25): error TS18048: 'firstIssue' is possibly 'undefined'.
    > const issuePath = firstIssue.path.join(".");
packages/server/src/email-api.ts(274,25): error TS18048: 'firstIssue' is possibly 'undefined'.
    > const issuePath = firstIssue.path.join(".");
```
1. Parse with each schema inside its own branch (so `data` has that schema's type), not one union variable. A local arrow function `invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply` using `error.issues[0]?.path.join(".") ?? ""` builds the 400 reply.
2. Keep the behavior exactly: same statuses and messages.

## Context


## Tests
npm test runs tsc first.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
