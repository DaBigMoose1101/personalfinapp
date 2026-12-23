target: packages/server/src/server.ts
markers: respond-to-api, handle-request, start-server

## Functions
```ts
/**
 * Answers one /api request that has already passed the Host, Origin and method checks. `path`
 * is the request path without its query: "/api" or starting with "/api/". Cases, in order:
 * - `api` is undefined: 404 "Not found".
 * - isAllowedToken(authorization, api.token) is false: 401 "Unauthorized".
 * - `path` is not exactly "/api/overview": 404 "Not found".
 * - readOverview(api.dir) rejects with a DataFileError: 500, the body is that error's message.
 * - any other failure: 500 "Internal error".
 * - success: 200, JSON_TYPE, JSON.stringify of the Overview.
 * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
 * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
 * Never rejects. Logs nothing.
 */
async function respondToApi(
  res: ServerResponse,
  path: string,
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
 */
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string; api?: ApiOptions },
): Promise<void> {
  throw new Error("not implemented");
}

/**
 * Starts the dashboard server, always bound to SERVER_HOST. `options.port` 0 picks a
 * free port; the actual port is what handleRequest is given for its Host and Origin
 * checks. handleRequest is also given `options.webRoot` and `options.api` (without `api`,
 * /api answers 404). Reads no data while starting. Resolves once listening, with `host` and
 * `port` read from the listening socket and `url` "http://127.0.0.1:<port>" (never with a
 * token). close() stops listening, also ends all open connections, and resolves when the
 * server has closed.
 * Rejects with an Error:
 * - <webRoot>/index.html is not an existing file:
 *   'The dashboard is not built. Run "npm start" from the project folder.'
 * - listen fails with EADDRINUSE:
 *   "Port <port> is already in use. Close the other program or set FINAPP_PORT."
 * - any other listen error: that error, unchanged.
 */
export async function startServer(options: {
  port: number;
  webRoot: string;
  api?: ApiOptions;
}): Promise<RunningServer> {
  throw new Error("not implemented");
}
```

## Context
Top of packages/server/src/server.ts has the imports (isAllowedHost, isAllowedOrigin, isAllowedToken, readOverview, DataFileError, ...), ApiOptions, RunningServer, SECURITY_HEADERS, TEXT_PLAIN, JSON_TYPE and respond(res, status, contentType, body, extraHeaders). isAllowedToken(authorization, token): boolean. readOverview(dir): Promise<Overview>.

handleRequest and startServer already worked before this change. Keep their behaviour and change only what their new doc comments add (the /api branch and passing `api` through). Their previous bodies:

```ts
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string },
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

    // 3. Resolve static path (drop query string)
    const rawUrl = req.url ?? "";
    const pathWithoutQuery = rawUrl.split("?")[0] ?? "";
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

    // 4. Read and serve the file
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

export async function startServer(options: {
  port: number;
  webRoot: string;
}): Promise<RunningServer> {
  // Check that webRoot/index.html exists and is a file
  const indexPath = join(options.webRoot, "index.html");
  try {
    const stats = await stat(indexPath);
    if (!stats.isFile()) {
      throw new Error('The dashboard is not built. Run "npm start" from the project folder.');
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'The dashboard is not built. Run "npm start" from the project folder.') {
      throw err;
    }
    throw new Error('The dashboard is not built. Run "npm start" from the project folder.');
  }

  return new Promise<RunningServer>((resolve, reject) => {
    let port = options.port;
    const server = createServer((req, res) => {
      handleRequest(req, res, { port, webRoot: options.webRoot });
    });

    const errorHandler = (err: Error) => {
      if (err instanceof Error && "code" in err && err.code === "EADDRINUSE") {
        reject(new Error(`Port ${options.port} is already in use. Close the other program or set FINAPP_PORT.`));
      } else {
        reject(err);
      }
    };

    server.on("error", errorHandler);

    server.listen(options.port, SERVER_HOST, () => {
      const addr = server.address();
      server.removeListener("error", errorHandler);

      let host: string;
      if (typeof addr === "string") {
        host = addr;
      } else if (addr !== null) {
        host = addr.address;
        port = addr.port;
      } else {
        host = SERVER_HOST;
      }

      const runningServer: RunningServer = {
        host,
        port,
        url: `http://127.0.0.1:${port}`,
        close: async () => {
          await new Promise<void>((resolveClose) => {
            server.close(() => resolveClose());
            server.closeAllConnections();
          });
        },
      };
      resolve(runningServer);
    });
  });
}
```

## Tests
packages/server/src/api.test.ts and packages/server/src/server.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. In handleRequest, call `await respondToApi(...)` and return.
