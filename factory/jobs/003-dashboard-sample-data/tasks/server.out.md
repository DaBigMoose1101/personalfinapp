# implement server

target: packages/server/src/server.ts
markers: respond-to-api, handle-request, start-server

## Turn 1 (tool_calls)

### Thinking

Let me understand what needs to be done:

1. I need to implement three functions in `packages/server/src/server.ts`:
   - `respondToApi` - handles `/api` requests
   - `handleRequest` - serves requests (needs to be updated to call `respondToApi` for API paths)
   - `startServer` - starts the server (needs to pass `api` option through)

2. The existing `handleRequest` and `startServer` bodies are provided, and I need to update them according to the new doc comments.

Let me first read the current file to understand the imports and existing code structure.

### Tool read_file

```
{"path":"packages/server/src/server.ts"}
```

→

```
    1  import { readFile, stat } from "node:fs/promises";
    2  import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
    3  import { join } from "node:path";
    4  import { SERVER_HOST } from "@finapp/shared";
    5  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
    6  import { readOverview } from "./overview.ts";
    7  import { contentTypeFor, resolveStaticPath } from "./static.ts";
    8  import { DataFileError } from "./storage.ts";
    9  
   10  export type RunningServer = {
   11    host: string;
   12    port: number;
   13    url: string;
   14    close(): Promise<void>;
   15  };
   16  
   17  /** What /api needs: the token requests must carry, and the data set directory to read. */
   18  export type ApiOptions = { token: string; dir: string };
   19  
   20  const SECURITY_HEADERS = {
   21    "Content-Security-Policy":
   22      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   23    "X-Content-Type-Options": "nosniff",
   24    "Referrer-Policy": "no-referrer",
   25    "Cache-Control": "no-cache",
   26  };
   27  
   28  const TEXT_PLAIN = "text/plain; charset=utf-8";
   29  const JSON_TYPE = "application/json; charset=utf-8";
   30  
   31  /**
   32   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   33   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   34   * then ends the response with `body`. Never adds CORS headers. No special case for
   35   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   36   */
   37  function respond(
   38    res: ServerResponse,
   39    status: number,
   40    contentType: string,
   41    body: string | Buffer,
   42    extraHeaders: Record<string, string> = {},
   43  ): void {
   44    const headers = {
   45      ...SECURITY_HEADERS,
   46      "Content-Type": contentType,
   47      "Content-Length": Buffer.byteLength(body),
   48      ...extraHeaders,
   49    };
   50    res.writeHead(status, headers);
   51    res.end(body);
   52  }
   53  
   54  // FACTORY:BEGIN respond-to-api
   55  /**
   56   * Answers one /api request that has already passed the Host, Origin and method checks. `path`
   57   * is the request path without its query: "/api" or starting with "/api/". Cases, in order:
   58   * - `api` is undefined: 404 "Not found".
   59   * - isAllowedToken(authorization, api.token) is false: 401 "Unauthorized".
   60   * - `path` is not exactly "/api/overview": 404 "Not found".
   61   * - readOverview(api.dir) rejects with a DataFileError: 500, the body is that error's message.
   62   * - any other failure: 500 "Internal error".
   63   * - success: 200, JSON_TYPE, JSON.stringify of the Overview.
   64   * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
   65   * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
   66   * Never rejects. Logs nothing.
   67   */
   68  async function respondToApi(
   69    res: ServerResponse,
   70    path: string,
   71    authorization: string | undefined,
   72    api: ApiOptions | undefined,
   73  ): Promise<void> {
   74    throw new Error("not implemented");
   75  }
   76  // FACTORY:END respond-to-api
   77  
   78  // FACTORY:BEGIN handle-request
   79  /**
   80   * Serves one request. Checks, in order:
   81   * 1. Host header or Origin header not allowed for `options.port`: 403 "Forbidden".
   82   * 2. Method other than GET or HEAD: 405 "Method not allowed" with "Allow: GET, HEAD".
   83   * 3. Drop everything from the first "?" in req.url. If that path is "/api" or starts with
   84   *    "/api/", answer with respondToApi (given req.headers.authorization and options.api) and
   85   *    never look it up as a file.
   86   * 4. Otherwise resolve it with resolveStaticPath. A null result, a missing file or a directory
   8
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test files to understand what behavior is expected:

### Tool read_file

```
{"path":"packages/server/src/api.test.ts"}
```

→

```
    1  import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
    2  import { request, type IncomingHttpHeaders } from "node:http";
    3  import { tmpdir } from "node:os";
    4  import { join } from "node:path";
    5  import type { Account, Transaction } from "@finapp/shared/schemas";
    6  import { afterEach, beforeEach, describe, expect, it } from "vitest";
    7  import { startServer, type ApiOptions, type RunningServer } from "./server.ts";
    8  import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";
    9  
   10  const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
   11  const TOKEN = "0f".repeat(32);
   12  const AUTH = { Authorization: `Bearer ${TOKEN}` };
   13  const MARKER = "SECRETMARKER";
   14  
   15  const ACCOUNT: Account = {
   16    id: "a1", name: "Checking é", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null,
   17  };
   18  const TX: Transaction = {
   19    id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop",
   20    pending: false, pendingTransactionId: null,
   21  };
   22  
   23  let base: string;
   24  let webRoot: string;
   25  let dir: string;
   26  const servers: RunningServer[] = [];
   27  
   28  beforeEach(async () => {
   29    base = await mkdtemp(join(tmpdir(), "finapp-api-"));
   30    webRoot = join(base, "dist");
   31    dir = join(base, "sample");
   32    await mkdir(join(webRoot, "api"), { recursive: true });
   33    await writeFile(join(webRoot, "index.html"), "<title>page</title>");
   34    // Files under /api in the web root must never be served.
   35    await writeFile(join(webRoot, "api", "overview"), MARKER);
   36    await writeFile(join(webRoot, "api", "other"), MARKER);
   37    await writeFile(join(webRoot, "apix"), "static");
   38    await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
   39    await writeTransactions(dir, "2026-02", [TX]);
   40  });
   41  
   42  afterEach(async () => {
   43    for (const server of servers.splice(0)) await server.close();
   44    await rm(base, { recursive: true, force: true });
   45  });
   46  
   47  async function start(api?: ApiOptions): Promise<RunningServer> {
   48    const server = await startServer({ port: 0, webRoot, api });
   49    servers.push(server);
   50    return server;
   51  }
   52  
   53  const withData = () => start({ token: TOKEN, dir });
   54  
   55  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   56  
   57  function send(server: RunningServer, path: string, options: { method?: string; headers?: Record<string, string> } = {}): Promise<Reply> {
   58    return new Promise((done, fail) => {
   59      const req = request(
   60        { host: "127.0.0.1", port: server.port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
   61        (res) => {
   62          const chunks: Buffer[] = [];
   63          res.on("data", (chunk: Buffer) => chunks.push(chunk));
   64          res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
   65        },
   66      );
   67      req.on("error", fail);
   68      req.end();
   69    });
   70  }
   71  
   72  function expectApiHeaders(headers: IncomingHttpHeaders): void {
   73    expect(headers["content-security-policy"]).toBe(CSP);
   74    expect(headers["x-content-type-options"]).toBe("nosniff");
   75    expect(headers["referrer-policy"]).toBe("no-referrer");
   76    expect(headers["cache-control"]).toBe("no-store");
   77    expect(Object.keys(headers).filter((name) => name.startsWith("access-control-"))).toEqual([]);
   78  }
   79  
   80  function expectError(reply: Reply, status: number, body: string): void {
   81    expect(reply.status).toBe(status);
   82    expect(reply.body).toBe(body);
   83    expect(reply.headers["content-type"]).toBe("
```

### Tool read_file

```
{"path":"packages/server/src/server.test.ts"}
```

→

```
    1  import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
    2  import { request, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from "node:http";
    3  import { connect, createServer } from "node:net";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { afterAll, beforeAll, describe, expect, it } from "vitest";
    7  import { handleRequest, startServer, type RunningServer } from "./server.ts";
    8  
    9  const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
   10  const INDEX = "<!doctype html><title>test page</title>é";
   11  const SCRIPT = "console.log('hi');\n";
   12  const SECRET = "TOP-SECRET-OUTSIDE-ROOT";
   13  
   14  let base: string;
   15  let webRoot: string;
   16  let server: RunningServer;
   17  
   18  beforeAll(async () => {
   19    base = await mkdtemp(join(tmpdir(), "finapp-server-"));
   20    webRoot = join(base, "dist");
   21    await mkdir(join(webRoot, "assets"), { recursive: true });
   22    await writeFile(join(webRoot, "index.html"), INDEX);
   23    await writeFile(join(webRoot, "assets", "app.js"), SCRIPT);
   24    await writeFile(join(webRoot, ".env"), SECRET);
   25    await writeFile(join(base, "package.json"), SECRET);
   26    // A link to itself cannot be read (ELOOP), even by root: stands for "other read errors".
   27    await symlink("loop.js", join(webRoot, "loop.js"));
   28  });
   29  
   30  afterAll(async () => {
   31    await server?.close();
   32    await rm(base, { recursive: true, force: true });
   33  });
   34  
   35  async function running(): Promise<RunningServer> {
   36    server ??= await startServer({ port: 0, webRoot });
   37    return server;
   38  }
   39  
   40  type Reply = { status: number; headers: IncomingHttpHeaders; body: string };
   41  
   42  /** node:http sends the path and Host exactly as given, unlike fetch. */
   43  async function send(
   44    path: string,
   45    options: { method?: string; headers?: Record<string, string> } = {},
   46  ): Promise<Reply> {
   47    const { port } = await running();
   48    return new Promise((done, fail) => {
   49      const req = request(
   50        { host: "127.0.0.1", port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
   51        (res) => {
   52          const chunks: Buffer[] = [];
   53          res.on("data", (chunk: Buffer) => chunks.push(chunk));
   54          res.on("end", () =>
   55            done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }),
   56          );
   57        },
   58      );
   59      req.on("error", fail);
   60      req.end();
   61    });
   62  }
   63  
   64  function expectSecurityHeaders(headers: IncomingHttpHeaders): void {
   65    expect(headers["content-security-policy"]).toBe(CSP);
   66    expect(headers["x-content-type-options"]).toBe("nosniff");
   67    expect(headers["referrer-policy"]).toBe("no-referrer");
   68    expect(headers["cache-control"]).toBe("no-cache");
   69    expect(Object.keys(headers).filter((name) => name.startsWith("access-control-"))).toEqual([]);
   70  }
   71  
   72  function expectError(reply: Reply, status: number, body: string): void {
   73    expect(reply.status).toBe(status);
   74    expect(reply.body).toBe(body);
   75    expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
   76    expectSecurityHeaders(reply.headers);
   77  }
   78  
   79  describe("handleRequest: files", () => {
   80    it("serves index.html at / with its type, length and security headers", async () => {
   81      const reply = await send("/");
   82      expect(reply.status).toBe(200);
   83      expect(reply.body).toBe(INDEX);
   84      expect(reply.headers["content-type"]).toBe("text/html; charset=utf-8");
   85      expect(reply.headers["content-length"]).toBe(String(Buffer.byteLength(IND
```

## Turn 3 (tool_calls)

### Thinking

Now I have a good understanding of the requirements. Let me implement the three functions:

1. `respondToApi` - handles `/api` requests
2. `handleRequest` - serves requests (updated to call `respondToApi` for API paths)
3. `startServer` - starts the server (updated to pass `api` option through)

Let me write each function:

### `respondToApi`:
- `api` is undefined: 404 "Not found"
- `isAllowedToken(authorization, api.token)` is false: 401 "Unauthorized"
- `path` is not exactly "/api/overview": 404 "Not found"
- `readOverview(api.dir)` rejects with a DataFileError: 500, the body is that error's message
- any other failure: 500 "Internal error"
- success: 200, JSON_TYPE, JSON.stringify of the Overview
- Extra header: "Cache-Control": "no-store"
- Never rejects. Logs nothing.

### `handleRequest`:
- Check Host/Origin first
- Check method (GET or HEAD)
- Drop query string
- If path is "/api" or starts with "/api/", call `respondToApi`
- Otherwise resolve with `resolveStaticPath`
- Handle ENOENT, EISDIR, ENOTDIR, ENAMETOOLONG as 404
- Other read errors: 500
- Success: 200 with file bytes and contentTypeFor
- Always wrapped in try/catch, unexpected exceptions become 500

### `startServer`:
- Check webRoot/index.html exists
- Create server with handleRequest, passing `api` through
- Handle EADDRINUSE error specially
- Resolve with host, port, url
- close() stops listening and resolves

Let me write the implementations:

### Reply

Now I'll implement all three functions. Let me start with `respondToApi`:

### Tool write_function

```
{"marker":"respond-to-api","code":"// FACTORY:BEGIN respond-to-api\n/**\n * Answers one /api request that has already passed the Host, Origin and method checks. `path`\n * is the request path without its query: \"/api\" or starting with \"/api/\". Cases, in order:\n * - `api` is undefined: 404 \"Not found\".\n * - isAllowedToken(authorization, api.token) is false: 401 \"Unauthorized\".\n * - `path` is not exactly \"/api/overview\": 404 \"Not found\".\n * - readOverview(api.dir) rejects with a DataFileError: 500, the body is that error's message.\n * - any other failure: 500 \"Internal error\".\n * - success: 200, JSON_TYPE, JSON.stringify of the Overview.\n * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and\n * the extra header \"Cache-Control\": \"no-store\" (which replaces the one in SECURITY_HEADERS).\n * Never rejects. Logs nothing.\n */\nasync function respondToApi(\n  res: ServerResponse,\n  path: string,\n  authorization: string | undefined,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (path !== \"/api/overview\") {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  try {\n    const overview = await readOverview(api.dir);\n    respond(res, 200, JSON_TYPE, JSON.stringify(overview), { \"Cache-Control\": \"no-store\" });\n  } catch (err) {\n    if (err instanceof DataFileError) {\n      respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}\n// FACTORY:END respond-to-api"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"respond-to-api","code":"/**\n * Answers one /api request that has already passed the Host, Origin and method checks. `path`\n * is the request path without its query: \"/api\" or starting with \"/api/\". Cases, in order:\n * - `api` is undefined: 404 \"Not found\".\n * - isAllowedToken(authorization, api.token) is false: 401 \"Unauthorized\".\n * - `path` is not exactly \"/api/overview\": 404 \"Not found\".\n * - readOverview(api.dir) rejects with a DataFileError: 500, the body is that error's message.\n * - any other failure: 500 \"Internal error\".\n * - success: 200, JSON_TYPE, JSON.stringify of the Overview.\n * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and\n * the extra header \"Cache-Control\": \"no-store\" (which replaces the one in SECURITY_HEADERS).\n * Never rejects. Logs nothing.\n */\nasync function respondToApi(\n  res: ServerResponse,\n  path: string,\n  authorization: string | undefined,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (!isAllowedToken(authorization, api.token)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (path !== \"/api/overview\") {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  try {\n    const overview = await readOverview(api.dir);\n    respond(res, 200, JSON_TYPE, JSON.stringify(overview), { \"Cache-Control\": \"no-store\" });\n  } catch (err) {\n    if (err instanceof DataFileError) {\n      respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n    } else {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n    }\n  }\n}"}
```

→

```
OK: wrote 45 lines between the respond-to-api markers; still to write: handle-request, start-server
```

## Turn 5 (tool_calls)

### Thinking

Good, now let me implement `handleRequest`. I need to update it to:
1. Check Host/Origin first (same as before)
2. Check method (same as before)
3. Drop query string and check if path starts with "/api/" or equals "/api" - if so, call respondToApi
4. Otherwise resolve with resolveStaticPath (same as before)
5. Handle errors (same as before)
6. Serve file (same as before)
7. Always wrapped in try/catch

The key change is step 3 - if the path is "/api" or starts with "/api/", call respondToApi instead of resolving as static.

### Tool write_function

```
{"marker":"handle-request","code":"/**\n * Serves one request. Checks, in order:\n * 1. Host header or Origin header not allowed for `options.port`: 403 \"Forbidden\".\n * 2. Method other than GET or HEAD: 405 \"Method not allowed\" with \"Allow: GET, HEAD\".\n * 3. Drop everything from the first \"?\" in req.url. If that path is \"/api\" or starts with\n *    \"/api/\", answer with respondToApi (given req.headers.authorization and options.api) and\n *    never look it up as a file.\n * 4. Otherwise resolve it with resolveStaticPath. A null result, a missing file or a directory\n *    (error codes ENOENT, EISDIR, ENOTDIR, ENAMETOOLONG): 404 \"Not found\". Any other read\n *    error: 500 \"Internal error\".\n * 5. Otherwise 200 with the file's bytes and contentTypeFor its path.\n * Error bodies are exactly those words as TEXT_PLAIN and never include a path or error\n * details. Every response is sent with respond(). Never rejects: any unexpected\n * exception becomes 500 \"Internal error\", and if even that cannot be sent the response\n * is destroyed. Logs nothing that came from the request.\n */\nexport async function handleRequest(\n  req: IncomingMessage,\n  res: ServerResponse,\n  options: { port: number; webRoot: string; api?: ApiOptions },\n): Promise<void> {\n  try {\n    // 1. Host and Origin checks\n    if (!isAllowedHost(req.headers.host, options.port) || !isAllowedOrigin(req.headers.origin, options.port)) {\n      respond(res, 403, TEXT_PLAIN, \"Forbidden\");\n      return;\n    }\n\n    // 2. Method check\n    const method = req.method;\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\" });\n      return;\n    }\n\n    // 3. Drop query string\n    const rawUrl = req.url ?? \"\";\n    const pathWithoutQuery = rawUrl.split(\"?\")[0] ?? \"\";\n\n    // Check if this is an /api request\n    if (pathWithoutQuery === \"/api\" || pathWithoutQuery.startsWith(\"/api/\")) {\n      await respondToApi(res, pathWithoutQuery, req.headers.authorization, options.api);\n      return;\n    }\n\n    // 4. Resolve static path\n    const staticPath = resolveStaticPath(options.webRoot, pathWithoutQuery);\n\n    if (staticPath === null) {\n      respond(res, 404, TEXT_PLAIN, \"Not found\");\n      return;\n    }\n\n    // Check file exists and is a file\n    let stats: { isFile: () => boolean };\n    try {\n      stats = await stat(staticPath);\n    } catch (err) {\n      if (\n        err instanceof Error &&\n        \"code\" in err &&\n        (err.code === \"ENOENT\" || err.code === \"EISDIR\" || err.code === \"ENOTDIR\" || err.code === \"ENAMETOOLONG\")\n      ) {\n        respond(res, 404, TEXT_PLAIN, \"Not found\");\n        return;\n      }\n      respond(res, 500, TEXT_PLAIN, \"Internal error\");\n      return;\n    }\n\n    if (!stats.isFile()) {\n      respond(res, 404, TEXT_PLAIN, \"Not found\");\n      return;\n    }\n\n    // 5. Read and serve the file\n    const fileContent = await readFile(staticPath);\n    const contentType = contentTypeFor(staticPath);\n    respond(res, 200, contentType, fileContent);\n  } catch (err) {\n    // Unexpected exception: try to send 500, or destroy if that fails\n    try {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\");\n    } catch {\n      res.destroy();\n    }\n  }\n}"}
```

→

```
OK: wrote 88 lines between the handle-request markers; still to write: start-server
```

## Turn 6 (tool_calls)

### Thinking

Good, now let me implement `startServer`. The key changes from the original:
1. The `options` type now includes `api?: ApiOptions`
2. When creating the server, pass `options.api` to handleRequest

The rest is the same - check webRoot/index.html exists, create server, handle errors, resolve with host/port/url.

### Tool write_function

```
{"marker":"start-server","code":"/**\n * Starts the dashboard server, always bound to SERVER_HOST. `options.port` 0 picks a\n * free port; the actual port is what handleRequest is given for its Host and Origin\n * checks. handleRequest is also given `options.webRoot` and `options.api` (without `api`,\n * /api answers 404). Reads no data while starting. Resolves once listening, with `host` and\n * `port` read from the listening socket and `url` \"http://127.0.0.1:<port>\" (never with a\n * token). close() stops listening, also ends all open connections, and resolves when the\n * server has closed.\n * Rejects with an Error:\n * - <webRoot>/index.html is not an existing file:\n *   'The dashboard is not built. Run \"npm start\" from the project folder.'\n * - listen fails with EADDRINUSE:\n *   \"Port <port> is already in use. Close the other program or set FINAPP_PORT.\"\n * - any other listen error: that error, unchanged.\n */\nexport async function startServer(options: {\n  port: number;\n  webRoot: string;\n  api?: ApiOptions;\n}): Promise<RunningServer> {\n  // Check that webRoot/index.html exists and is a file\n  const indexPath = join(options.webRoot, \"index.html\");\n  try {\n    const stats = await stat(indexPath);\n    if (!stats.isFile()) {\n      throw new Error('The dashboard is not built. Run \"npm start\" from the project folder.');\n    }\n  } catch (err) {\n    if (err instanceof Error && err.message === 'The dashboard is not built. Run \"npm start\" from the project folder.') {\n      throw err;\n    }\n    throw new Error('The dashboard is not built. Run \"npm start\" from the project folder.');\n  }\n\n  return new Promise<RunningServer>((resolve, reject) => {\n    let port = options.port;\n    const server = createServer((req, res) => {\n      handleRequest(req, res, { port, webRoot: options.webRoot, api: options.api });\n    });\n\n    const errorHandler = (err: Error) => {\n      if (err instanceof Error && \"code\" in err && err.code === \"EADDRINUSE\") {\n        reject(new Error(`Port ${options.port} is already in use. Close the other program or set FINAPP_PORT.`));\n      } else {\n        reject(err);\n      }\n    };\n\n    server.on(\"error\", errorHandler);\n\n    server.listen(options.port, SERVER_HOST, () => {\n      const addr = server.address();\n      server.removeListener(\"error\", errorHandler);\n\n      let host: string;\n      if (typeof addr === \"string\") {\n        host = addr;\n      } else if (addr !== null) {\n        host = addr.address;\n        port = addr.port;\n      } else {\n        host = SERVER_HOST;\n      }\n\n      const runningServer: RunningServer = {\n        host,\n        port,\n        url: `http://127.0.0.1:${port}`,\n        close: async () => {\n          await new Promise<void>((resolveClose) => {\n            server.close(() => resolveClose());\n            server.closeAllConnections();\n          });\n        },\n      };\n      resolve(runningServer);\n    });\n  });\n}"}
```

→

```
OK: wrote 79 lines between the start-server markers; all functions written
```

## Stopped: every marker written
