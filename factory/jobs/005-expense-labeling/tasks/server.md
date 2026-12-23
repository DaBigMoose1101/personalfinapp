target: packages/server/src/server.ts
markers: read-body, respond-to-change, handle-request

## Functions
```ts
/**
 * The request's whole body as UTF-8 text (join the chunks as Buffers before decoding), or null
 * as soon as more than `limit` bytes have arrived (exactly `limit` is allowed). After that
 * nothing more is kept: drop what was collected and let the rest flow and be discarded (do not
 * destroy the request, so that a reply can still be sent). Rejects if the request fails or is
 * aborted before it ends.
 */
function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  throw new Error("not implemented");
}
// 
/**
 * Answers a POST to one of CHANGE_PATHS that has passed the Host, Origin and method checks.
 * Every reply has the extra header "Cache-Control": "no-store"; errors are TEXT_PLAIN. In order:
 * - `api` is undefined: 404 "Not found";
 * - the token, as in respondToApi: if `path` starts with "/api/agent/" and api.agentToken !==
 *   undefined, req.headers.authorization must pass isAllowedToken with api.agentToken; every
 *   other case with api.token. Else 401 "Unauthorized";
 * - an agent path while api.agentToken is undefined: 404 "Not found";
 * - only now read the body with readBody(req, MAX_BODY_BYTES); null: 413 "Request too large";
 * - applyChange(api.dir, path, body): reply with its status and body, JSON_TYPE for 200,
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
// 
/**
 * Serves one request. Checks, in order:
 * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
 * 2. If the path (req.url up to the first "?") is in CHANGE_PATHS: a method other than POST is
 *    405 "Method not allowed" with "Allow: POST"; a POST is answered by
 *    respondToChange(req, res, path, options.api), and nothing below applies.
 *    Otherwise a method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
 * 3. Drop everything from the first "?" in req.url. If that path is "/api" or starts with
 *    "/api/", answer with respondToApi (given req.headers.authorization and options.api) and
 *    never look it up as a file.
 * 4. Otherwise resolve it with resolveStaticPath. A null result, a missing file or a directory
 *    (error codes ENOENT, EISDIR, ENOTDIR, ENAMETOOLONG): 404 "Not found". Any other read
 *    error: 500 "Internal error".
 * 5. Otherwise 200 with the file's bytes and contentTypeFor its path.
 * Error bodies are exactly those words as TEXT_PLAIN and never include a path or error
 * details. Every response is sent with respond(). Never rejects: any unexpected
 * exception becomes 500 "Internal error", and if even that cannot be sent the response
 * is destroyed. Logs nothing that came from the request.
 * respondToApi is also given the query: the text after the first "?" in req.url, or "".
 */
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string; api?: ApiOptions },
): Promise<void> {
  throw new Error("not implemented");
}
// ```

## Context
In this file: respond, TEXT_PLAIN, JSON_TYPE, MAX_BODY_BYTES, ApiOptions, respondToApi. applyChange and CHANGE_PATHS come from packages/server/src/change-api.ts. isAllowedToken: guard.ts. DataFileError is imported.
Write respondToChange as the doc says. handleRequest is the previous version below, plus the CHANGE_PATHS step 2 from its doc comment (compute the path without the query before the method check). Keep everything else the same:
```ts
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string; api?: ApiOptions },
): Promise<void> {
  try {
    // 1. Host and Origin checks
    if (!isAllowedHost(req.headers.host, options.port) || !isAllowedOrigin(req.headers.origin, options.port)) {
      respond(res, 403, TEXT_PLAIN, "Forbidden");
      return;
    }

    // 2. Method check
    const method = req.method;
    if (method !== "GET" && method !== "HEAD") {
      respond(res, 405, TEXT_PLAIN, "Method not allowed", { Allow: "GET, HEAD" });
      return;
    }

    // 3. Drop query string
    const rawUrl = req.url ?? "";
    const queryIndex = rawUrl.indexOf("?");
    const pathWithoutQuery = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
    const query = queryIndex === -1 ? "" : rawUrl.slice(queryIndex + 1);

    // Check if this is an /api request
    if (pathWithoutQuery === "/api" || pathWithoutQuery.startsWith("/api/")) {
      await respondToApi(res, pathWithoutQuery, query, req.headers.authorization, options.api);
      return;
    }

    // 4. Resolve static path
    const staticPath = resolveStaticPath(options.webRoot, pathWithoutQuery);

    if (staticPath === null) {
      respond(res, 404, TEXT_PLAIN, "Not found");
      return;
    }

    // Check file exists and is a file
    let stats: { isFile: () => boolean };
    try {
      stats = await stat(staticPath);
    } catch (err) {
      if (
        err instanceof Error &&
        "code" in err &&
        (err.code === "ENOENT" || err.code === "EISDIR" || err.code === "ENOTDIR" || err.code === "ENAMETOOLONG")
      ) {
        respond(res, 404, TEXT_PLAIN, "Not found");
        return;
      }
      respond(res, 500, TEXT_PLAIN, "Internal error");
      return;
    }

    if (!stats.isFile()) {
      respond(res, 404, TEXT_PLAIN, "Not found");
      return;
    }

    // 5. Read and serve the file
    const fileContent = await readFile(staticPath);
    const contentType = contentTypeFor(staticPath);
    respond(res, 200, contentType, fileContent);
  } catch (err) {
    // Unexpected exception: try to send 500, or destroy if that fails
    try {
      respond(res, 500, TEXT_PLAIN, "Internal error");
    } catch {
      res.destroy();
    }
  }
}
```

## Tests
packages/server/src/changes-http.test.ts, server.test.ts, api.test.ts, agent-http.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
In readBody use req.on("data"/"end"/"error"/"aborted") inside a new Promise; do not use `for await` with break, which destroys the request.
