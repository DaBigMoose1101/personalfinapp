target: packages/web/src/chat.ts
markers: request-chat, use-chat

## Functions
```ts
// FACTORY:BEGIN request-chat
/**
 * One chat request. With `body` undefined: a GET of `path` with the header Authorization:
 * "Bearer <token>". Otherwise a POST with also "Content-Type": "application/json" and
 * JSON.stringify(body). Both pass `signal`. Resolves to: status 200: { status: "ok", chat: the
 * reply's JSON }; 401: { status: "locked" }; any other status: { status: "error", message: the
 * reply's text }; fetch or reading the reply failing (also when aborted): { status: "error",
 * message: NOT_RUNNING }. Never rejects.
 */
export async function requestChat(token: string, path: string, body: unknown, signal: AbortSignal): Promise<ChatResult> {
  throw new Error("not implemented");
}
// FACTORY:END request-chat


// FACTORY:BEGIN use-chat
/**
 * A React hook for the conversation. With a null token it makes no request and send resolves
 * false. Otherwise, in an effect on [token], it loads GET "/api/chat" once. After each reply that
 * is applied:
 * - "ok": chat = result.chat, problem = null; if chat.status is "working", GET "/api/chat" again
 *   CHAT_POLL_MS later (setTimeout, never setInterval); if "idle", no more requests;
 * - "error": problem = result.message (chat is kept), GET "/api/chat" again CHAT_RETRY_MS later;
 * - "locked": onLocked(), and no more requests.
 * At most one timer is pending: starting any request clears it. Every request gets a number that
 * grows; a reply whose number is lower than that of an applied reply is ignored completely, so an
 * older reply never replaces a newer one.
 * send(text): POST "/api/chat/send" with { text }; resolves true if that reply was "ok", else
 * false (also after unmounting). While one send is in flight, another resolves false without a
 * request. stop(): POST "/api/chat/stop" with {}. reset(): POST "/api/chat/new" with {}. Their
 * replies are applied by the same rules.
 * Unmounting (or a new token) clears the timer, aborts all requests with one AbortController and
 * ignores whatever arrives later. Keep `onLocked` in a ref so a new callback restarts nothing.
 */
export function useChat(token: string | null, onLocked: () => void): ChatControls {
  throw new Error("not implemented");
}
// FACTORY:END use-chat

```

## Context
Similar code: loadOverview and postChange in packages/web/src/load.ts; useLiveUpdates in packages/web/src/live.ts; useChanges in packages/web/src/changes.ts. ChatState: packages/shared/src/chat.ts.

## Tests
packages/web/src/chat.test.tsx: describe 'requestChat', 'useChat', 'ChatSection'.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess. useState, useEffect, useRef are imported.
