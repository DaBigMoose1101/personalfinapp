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
  const method = req.method;
  const routeMethod = CHAT_ROUTES.get(path);

  if (routeMethod === "GET") {
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD", "Cache-Control": "no-store" });
      return;
    }
  } else if (routeMethod === "POST") {
    if (method !== "POST") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "POST", "Cache-Control": "no-store" });
      return;
    }
  }

  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(req.headers.authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (api.chat === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body = "";
  if (routeMethod === "POST") {
    try {
      body = await readBody(req, MAX_BODY_BYTES);
    } catch {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      return;
    }
    if (body === null) {
      respond(res, 413, TEXT_PLAIN, "Request too large", { "Cache-Control": "no-store" });
      return;
    }
  }

  try {
    const result = await applyChatRequest(api.chat, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch {
    respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
  }
}
// FACTORY:END respond-to-chat
```

## Output
```
server.ts(305,7): error TS2322: Type 'string | null' is not assignable to type 'string'.
```

## Diagnosis and fixes
1. readBody returns `string | null`. Read it into a `const read = await readBody(...)` inside the try; after the try check `read === null` for the 413, then assign it to `body`. (For example declare `let read: string | null;` before the try.)

## Context
readBody: packages/server/src/server.ts.

## Tests
packages/server/src/chat-http.test.ts

## Constraints
Keep all other behaviour. No new functions at module level, no new imports, no `any` or casts.
