target: packages/server/src/email-api.ts
markers: email-inboxes-report, search-email-report, read-email-report, apply-email-request, read-agent-email

## Functions

```ts
// FACTORY:BEGIN email-inboxes-report
/**
 * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,
 * checkedAt }] }. Never an address, provider or password, and no other key.
 */
export function emailInboxesReport(state: EmailState): EmailInboxesReport {
  throw new Error("not implemented");
}
// FACTORY:END email-inboxes-report

// FACTORY:BEGIN search-email-report
/**
 * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
 * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
 * and the page is not empty, else null. senderName, senderAddress and subject go through
 * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
 * body) are never copied.
 */
export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
  throw new Error("not implemented");
}
// FACTORY:END search-email-report

// FACTORY:BEGIN read-email-report
/**
 * The cleaned message, with exactly the keys of ReadEmailReport. body is
 * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's
 * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts
 * appear only inside `untrusted`.
 */
export function readEmailReport(message: MailBody): ReadEmailReport {
  throw new Error("not implemented");
}
// FACTORY:END read-email-report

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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END read-agent-email
```

## Context
Schemas: end of packages/shared/src/agent-inputs.ts. cleanEmailText, cleanEmailLine: packages/shared/src/email-text.ts. parseQuery: packages/server/src/agent-api.ts:31. Email: packages/server/src/email.ts. A similar file is packages/server/src/bank-api.ts. Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). 

## Tests
packages/server/src/email-http.test.ts (describe blocks before "the routes").

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
