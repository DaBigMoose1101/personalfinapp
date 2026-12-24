target: packages/server/src/server.ts
markers: respond-to-chat

## Functions
```ts
// FACTORY:BEGIN respond-to-chat
/**
 * Answers a request to one of CHAT_ROUTES that has passed the Host and Origin checks. Every
 * reply is sent with respond() and the extra header "Cache-Control": "no-store"; errors are
 * TEXT_PLAIN. In order:
 * - the method: a "GET" route accepts GET and HEAD, a "POST" route only POST. Otherwise 405
 *   "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.token (the dashboard's; the
 *   agent's token is refused): else 401 "Unauthorized";
 * - api.chat is undefined: 404 "Not found";
 * - for a POST route only, now read the body with readBody(req, MAX_BODY_BYTES); null: 413
 *   "Request too large" (a GET route passes "" on);
 * - applyChatRequest(api.chat, path, body): reply with its status and body, JSON_TYPE for 200,
 *   TEXT_PLAIN otherwise;
 * - any failure: 500 "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToChat(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-chat

```

## Context
respond, readBody, MAX_BODY_BYTES, TEXT_PLAIN, JSON_TYPE, respondToChange (a similar handler): packages/server/src/server.ts. CHAT_ROUTES, applyChatRequest: packages/server/src/chat-api.ts. isAllowedToken: packages/server/src/guard.ts.

## Tests
packages/server/src/chat-http.test.ts.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess.
