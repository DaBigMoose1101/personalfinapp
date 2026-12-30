target: packages/web/src/email.ts
markers: request-email, use-email

## Functions

```ts
// FACTORY:BEGIN request-email
/**
 * One email request. Without `body`: fetch(path, { signal, headers: { Authorization:
 * "Bearer <token>" } }). With `body` (a string): also method "POST" and "Content-Type":
 * "application/json". Status 200: { status: "ok", email: the reply's JSON }; 401: { status:
 * "locked" }; any other status: { status: "error", message: the reply's text }; fetch or reading
 * the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {
  throw new Error("not implemented");
}
// FACTORY:END request-email

// FACTORY:BEGIN use-email
/**
 * A React hook modeled on useBanks in banks.ts.
 * - On [token], and once more each time `revision` changes after the first render (not while an
 *   action is in flight): GET "/api/email".
 * - An "ok" reply sets email; while email.checking is true, GET again EMAIL_POLL_MS later
 *   (setTimeout, at most one timer pending), else no more requests.
 * - "locked": onLocked(), no more requests.
 * - A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the
 *   next good reply clears it.
 * - A failed action: problem is its message, then GET "/api/email" once; the message stays until
 *   the next action is sent.
 * - connect(fields) POSTs "/api/email/connect" with JSON.stringify(fields), check() POSTs
 *   "/api/email/check" with "{}", remove(inboxId) POSTs "/api/email/remove" with
 *   JSON.stringify({ inboxId }). Only one action at a time: while one is in flight the others do
 *   nothing (connect resolves false) and `busy` is true. connect resolves true only for "ok".
 * Ignore a reply older than one already applied (number the requests). After an await, do
 * nothing if the signal is aborted (connect then resolves false). Unmounting or a new token
 * clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref.
 * The password is only ever in the request body: never in state, a ref, storage or a log.
 */
export function useEmail(token: string, onLocked: () => void, revision?: number): EmailControls {
  throw new Error("not implemented");
}
// FACTORY:END use-email
```

## Context
packages/web/src/banks.ts is the model (requestBanks, useBanks, useRevisionReload); read it. EmailState: packages/shared/src/email.ts. React 19. A second action while one is in flight must be refused synchronously, so track it in a ref as well as in state.

## Tests
packages/web/src/email.test.tsx: describe requestEmail and useEmail.

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. Never log or store the password.
