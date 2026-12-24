target: packages/web/src/banks.ts
markers: request-banks, use-banks

## Functions

```ts
// FACTORY:BEGIN request-banks
/**
 * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
 * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
 * and body "{}". Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
 * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
 * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
 * rejects.
 */
export async function requestBanks(token: string, path: string, post: boolean, signal: AbortSignal): Promise<BankResult> {
  throw new Error("not implemented");
}
// FACTORY:END request-banks

// FACTORY:BEGIN use-banks
/**
 * A React hook modeled on useChat in chat.ts. In an effect on [token] it loads GET "/api/banks" once
 * with requestBanks. Then:
 * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
 *   later (setTimeout, never setInterval); if "idle", no more requests;
 * - "locked": onLocked(), and no more requests;
 * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
 *   successful reply clears that message;
 * - a failed POST (connect, cancel, sync): show its message, and GET "/api/banks" once at once to
 *   learn the current state; that message stays until the user's next action is sent (a successful
 *   GET does not clear it).
 * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
 * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
 * clears the action message when it is sent. While one action is in flight, further connect or sync
 * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
 * ignore a reply older than one already applied. At most one timer is pending: starting a request
 * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new
 * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref
 * so a new callback restarts nothing. Call every function through refs or define it so that timers
 * never use stale state.
 */
export function useBanks(token: string, onLocked: () => void): BankControls {
  throw new Error("not implemented");
}
// FACTORY:END use-banks
```

## Context

- Model: requestChat and useChat in packages/web/src/chat.ts (read that file). BankState: packages/shared/src/banks.ts. BankResult and BankControls are above the stubs.

## Tests

packages/web/src/banks.test.tsx

## Constraints

Only react and the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
