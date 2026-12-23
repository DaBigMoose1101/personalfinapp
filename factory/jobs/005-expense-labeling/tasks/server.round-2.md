target: packages/server/src/server.ts
markers: respond-to-change

## Functions
```ts
/**
 * Answers a POST to one of CHANGE_PATHS that has passed the Host, Origin and method checks.
 * Every reply has the extra header "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - `api` is undefined: 404 "Not found";
 * - the token, as in respondToApi: if `path` starts with "/api/agent/" and api.agentToken !==
 *   undefined, req.headers.authorization must pass isAllowedToken with api.agentToken; every
 *   other case with api.token. Else 401 "Unauthorized";
 * - an agent path while api.agentToken is undefined: 404 "Not found";
 * - only now read the body with readBody(req, MAX_BODY_BYTES); null: 413 "Request too large";
 * - applyChange(api.dir, path, body, api.search): reply with its status and body, JSON_TYPE for 200,
 *   TEXT_PLAIN otherwise;
 * - a DataFileError: 500 with its message; any other failure (readBody included): 500
 *   "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToChange(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
Previous body (change only what the doc comment now adds):
```ts
async function respondToChange(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  api: ApiOptions | undefined,
): Promise<void> {
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
  const tokenToUse = isAgentPath ? api.agentToken! : api.token;

  if (!isAllowedToken(req.headers.authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (path.startsWith("/api/agent/") && api.agentToken === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  let body: string | null;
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

  try {
    const result = await applyChange(api.dir, path, body);
    const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
    respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
  } catch (err) {
    if (err instanceof DataFileError) {
      respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}
```

## Tests
packages/server/src/changes-http.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

