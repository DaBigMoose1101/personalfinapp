target: packages/server/src/server.ts
markers: respond, handle-request, start-server

## Functions

```ts
// FACTORY:BEGIN respond
/**
 * Sends one complete response: the given status, every header in SECURITY_HEADERS,
 * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
 * then ends the response with `body`. Never adds CORS headers. No special case for
 * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
 */
function respond(
  res: ServerResponse,
  status: number,
  contentType: string,
  body: string | Buffer,
  extraHeaders: Record<string, string> = {},
): void {
  throw new Error("not implemented");
}
// FACTORY:END respond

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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END start-server
```

## Context

Already in the file: imports readFile, stat, createServer, IncomingMessage, ServerResponse, join, SERVER_HOST ("127.0.0.1"), isAllowedHost(host, port), isAllowedOrigin(origin, port) (packages/server/src/guard.ts), contentTypeFor(path), resolveStaticPath(root, urlPath): string | null (packages/server/src/static.ts), type RunningServer = { host; port; url; close(): Promise<void> }, const SECURITY_HEADERS, const TEXT_PLAIN.

## Tests

packages/server/src/server.test.ts (all three functions); also packages/web/src/build.test.ts

## Constraints

- No new imports or top-level functions (arrow functions local to a body are fine).
- handleRequest: put the whole body, including reading req.headers, inside try/catch. In the catch, try to respond 500 "Internal error"; wrap that in another try and call res.destroy() if it throws. Read headers as req.headers.host and req.headers.origin; req.url may be undefined (treat as "").
- respond: use res.writeHead(status, headers) and res.end(body); Content-Length is Buffer.byteLength(body).
- startServer: check webRoot/index.html with stat(...).isFile() inside try/catch before creating the server. The port for handleRequest is known only after listening: read it from server.address() (which may be typed string | AddressInfo | null; narrow it with typeof, no casts). Wait for listen with a Promise that rejects on the server's "error" event; server.listen(70000) throws synchronously, which inside the Promise executor also rejects. close(): call server.close(...) then server.closeAllConnections().
- Error `code` is read without casts, e.g. `error instanceof Error && "code" in error && error.code === "EADDRINUSE"`.
