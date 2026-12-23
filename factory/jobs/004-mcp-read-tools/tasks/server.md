target: packages/server/src/server.ts
markers: respond-to-api, handle-request

## Functions
```ts
/**
 * Answers one /api request that has already passed the Host, Origin and method checks. `path`
 * is the request path without its query: "/api" or starting with "/api/". `query` is the text
 * after the first "?" of the request URL, or "". Cases, in order:
 * - `api` is undefined: 404 "Not found".
 * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
 *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
 *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
 * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
 *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
 * - `path` is not exactly "/api/overview": 404 "Not found".
 * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
 * For both reports and the overview: a rejection with a DataFileError gives 500 with that
 * error's message; any other failure 500 "Internal error".
 * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
 * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
 * Never rejects. Logs nothing.
 */
async function respondToApi(
  res: ServerResponse,
  path: string,
  query: string,
  authorization: string | undefined,
  api: ApiOptions | undefined,
): Promise<void> {
  throw new Error("not implemented");
}

/**
 * Serves one request. Checks, in order:
 * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
 * 2. Method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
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
```

## Context
Top of the file has the imports (isAllowedHost, isAllowedOrigin, isAllowedToken(authorization, token): boolean (false for an empty token), readOverview, readAgentReport(dir, name, query): Promise<{ status: 200|400|404; body: string }>, resolveStaticPath, contentTypeFor, DataFileError), ApiOptions, TEXT_PLAIN, JSON_TYPE and respond(res, status, contentType, body, extraHeaders).

Previous body of respondToApi (signature had no `query`):
```ts
async function respondToApi(...): Promise<void> {
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  if (!isAllowedToken(authorization, api.token)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (path !== "/api/overview") {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  try {
    const overview = await readOverview(api.dir);
    respond(res, 200, JSON_TYPE, JSON.stringify(overview), { "Cache-Control": "no-store" });
  } catch (err) {
    if (err instanceof DataFileError) {
      respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
    } else {
      respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
    }
  }
}
```
handleRequest worked before; the ONLY change is that it now passes the query to respondToApi as the third argument: respondToApi(res, pathWithoutQuery, query, req.headers.authorization, options.api), where query is rawUrl after the first "?" (rawUrl.indexOf("?"), then slice; "" if there is none; later "?" characters stay in the query). Previous body:
```ts
export async function handleRequest(...): Promise<void> {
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
    const pathWithoutQuery = rawUrl.split("?")[0] ?? "";

    // Check if this is an /api request
    if (pathWithoutQuery === "/api" || pathWithoutQuery.startsWith("/api/")) {
      await respondToApi(res, pathWithoutQuery, req.headers.authorization, options.api);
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
packages/server/src/agent-http.test.ts, packages/server/src/api.test.ts, packages/server/src/server.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

