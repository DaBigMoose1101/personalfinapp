target: packages/server/src/server.ts
markers: handle-request, start-server

## Current code

```ts
// FACTORY:BEGIN handle-request
/**
 * Serves one request from the built dashboard in `options.webRoot`. Checks, in order:
 * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
 * 2. Method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
 * 3. Drop everything from the first "?" in req.url and resolve with resolveStaticPath.
 *    A null result, a missing file or a directory (error codes ENOENT, EISDIR, ENOTDIR,
 *    ENAMETOOLONG): 404 "Not found". Any other read error: 500 "Internal error".
 * 4. Otherwise 200 with the file's bytes and contentTypeFor its path.
 * Error bodies are exactly those words as TEXT_PLAIN and never include a path or error
 * details. Every response is sent with respond(). Never rejects: any unexpected
 * exception becomes 500 "Internal error", and if even that cannot be sent the response
 * is destroyed. Logs nothing that came from the request.
 */
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: { port: number; webRoot: string },
): Promise<void> {
  try {
    // 1. Host and Origin checks
    const hostHeader = req.headers.host;
    const originHeader = req.headers.origin;

    if (hostHeader !== undefined && !isAllowedHost(hostHeader, options.port)) {
      respond(res, 403, TEXT_PLAIN, "Forbidden");
      return;
    }
    if (originHeader !== undefined && !isAllowedOrigin(originHeader, options.port)) {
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
    const pathWithoutQuery = rawUrl.split("?")[0];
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
// FACTORY:END handle-request
// FACTORY:BEGIN start-server
/**
 * Starts the dashboard server, always bound to SERVER_HOST. `options.port` 0 picks a
 * free port; the actual port is what handleRequest is given for its Host and Origin
 * checks. Resolves once listening, with `host` and `port` read from the listening
 * socket and `url` "http://127.0.0.1:<port>". close() stops listening, also ends all
 * open connections, and resolves when the server has closed.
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
    const server = createServer((req, res) => {
      handleRequest(req, res, { port: options.port, webRoot: options.webRoot });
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
      let port: number;
      if (typeof addr === "string") {
        host = addr;
        port = options.port;
      } else if (addr !== null) {
        host = addr.address;
        port = addr.port;
      } else {
        host = SERVER_HOST;
        port = options.port;
      }

      const runningServer: RunningServer = {
        host,
        port,
        url: `http://127.0.0.1:${port}`,
        close: async () => {
          await new Promise<void>((resolveClose) => {
            server.close(() => resolveClose());
          });
          server.closeAllConnections();
        },
      };
      resolve(runningServer);
    });
  });
}
// FACTORY:END start-server
```

## Failing tests and output (packages/server/src/server.test.ts)

- Every request to a server started with `port: 0` gets 403 instead of 200/404/405/500.
- "refuses a request with no Host header": a raw `GET / HTTP/1.0` with no Host must get 403 "Forbidden".
- "closes even with an open connection": close() must resolve while a client connection is still open.
- tsc: server.ts(93,59) error TS2345: 'string | undefined' is not assignable to 'string' (`rawUrl.split("?")[0]`).

## Diagnosis and fixes

1. startServer passes `options.port` (0) to handleRequest. Pass the real port: declare `let port = options.port;` before createServer, assign the listening port to it in the listen callback, and have the request handler use `{ port, webRoot: options.webRoot }`.
2. handleRequest only calls isAllowedHost when the header exists, so a missing Host is accepted. Security bug. Replace both checks with: if (!isAllowedHost(req.headers.host, options.port) || !isAllowedOrigin(req.headers.origin, options.port)) -> 403. Both functions already accept undefined.
3. `rawUrl.split("?")[0]` has type string | undefined. Use `rawUrl.split("?")[0] ?? ""`.
4. close() awaits server.close() before calling closeAllConnections(), so it hangs while a connection is open. Start server.close(callback) first and call server.closeAllConnections() inside the same Promise executor, without awaiting in between.

## Context

isAllowedHost(host: string | undefined, port: number): boolean and isAllowedOrigin(origin: string | undefined, port: number): boolean, from guard.ts. respond(res, status, contentType, body, extraHeaders?) is already in the file.

## Constraints

No new imports or top-level functions. No casts.
