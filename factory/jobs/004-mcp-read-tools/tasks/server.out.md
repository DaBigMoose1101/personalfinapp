# implement server

target: packages/server/src/server.ts
markers: respond-to-api, handle-request

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief carefully:

1. I need to update `respondToApi` to:
   - Accept a new `query` parameter
   - Handle agent paths (starting with "/api/agent/" when `api.agentToken !== undefined`)
   - For agent paths: use `api.agentToken` for auth, call `readAgentReport(api.dir, <path after "/api/agent/">, query)`
   - For non-agent paths: use `api.token` for auth
   - For agent paths: reply with JSON_TYPE for 200, TEXT_PLAIN otherwise
   - For overview: reply with JSON_TYPE for 200
   - Keep the existing behavior for non-agent paths

2. I need to update `handleRequest` to:
   - Extract the query string (text after first "?" in req.url)
   - Pass the query as the third argument to `respondToApi`

Let me first read the file to see the current state and imports.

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
    5  import { readAgentReport } from "./agent-api.ts";
    6  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
    7  import { readOverview } from "./overview.ts";
    8  import { contentTypeFor, resolveStaticPath } from "./static.ts";
    9  import { DataFileError } from "./storage.ts";
   10  
   11  export type RunningServer = {
   12    host: string;
   13    port: number;
   14    url: string;
   15    close(): Promise<void>;
   16  };
   17  
   18  /**
   19   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   20   * read, and optionally the agent's token, which opens only /api/agent/.
   21   */
   22  export type ApiOptions = { token: string; dir: string; agentToken?: string };
   23  
   24  const SECURITY_HEADERS = {
   25    "Content-Security-Policy":
   26      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   27    "X-Content-Type-Options": "nosniff",
   28    "Referrer-Policy": "no-referrer",
   29    "Cache-Control": "no-cache",
   30  };
   31  
   32  const TEXT_PLAIN = "text/plain; charset=utf-8";
   33  const JSON_TYPE = "application/json; charset=utf-8";
   34  
   35  /**
   36   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   37   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   38   * then ends the response with `body`. Never adds CORS headers. No special case for
   39   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   40   */
   41  function respond(
   42    res: ServerResponse,
   43    status: number,
   44    contentType: string,
   45    body: string | Buffer,
   46    extraHeaders: Record<string, string> = {},
   47  ): void {
   48    const headers = {
   49      ...SECURITY_HEADERS,
   50      "Content-Type": contentType,
   51      "Content-Length": Buffer.byteLength(body),
   52      ...extraHeaders,
   53    };
   54    res.writeHead(status, headers);
   55    res.end(body);
   56  }
   57  
   58  // FACTORY:BEGIN respond-to-api
   59  /**
   60   * Answers one /api request that has already passed the Host, Origin and method checks. `path`
   61   * is the request path without its query: "/api" or starting with "/api/". `query` is the text
   62   * after the first "?" of the request URL, or "". Cases, in order:
   63   * - `api` is undefined: 404 "Not found".
   64   * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
   65   *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
   66   *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
   67   * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
   68   *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
   69   * - `path` is not exactly "/api/overview": 404 "Not found".
   70   * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
   71   * For both reports and the overview: a rejection with a DataFileError gives 500 with that
   72   * error's message; any other failure 500 "Internal error".
   73   * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
   74   * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
   75   * Never rejects. Logs nothing.
   76   */
   77  async function respondToApi(
   78    res: ServerResponse,
   79    path: string,
   80    query: string,
   81    authorization: string | undefined,
   82    api: ApiOptions | undefined,
   83  ): Promise<void> {
   84    throw new Error("not implemented");
 
```

## Turn 2 (tool_calls)

### Thinking

Now I have the full file. Let me implement both functions.

For `respondToApi`:
1. If `api` is undefined: 404 "Not found"
2. Check if it's an agent path (starts with "/api/agent/") AND `api.agentToken !== undefined`
   - If agent path: use `api.agentToken` for auth
   - Otherwise: use `api.token` for auth
3. If auth fails: 401 "Unauthorized"
4. If agent path: call `readAgentReport(api.dir, <path after "/api/agent/">, query)`, reply with JSON_TYPE for 200, TEXT_PLAIN otherwise
5. If path is not exactly "/api/overview": 404 "Not found"
6. Success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir)
7. For both reports and overview: DataFileError gives 500 with that error's message; any other failure 500 "Internal error"
8. Every reply uses "Cache-Control": "no-store"

For `handleRequest`:
1. Host/Origin check: 403 "Forbidden"
2. Method check: 405 "Method not allowed" with "Allow: GET, HEAD"
3. Drop query string, check if /api path
4. If /api path: call respondToApi with query
5. Otherwise: resolve static path, serve file
6. Error handling: 500 "Internal error" or destroy response

Let me write the implementations:

```ts
async function respondToApi(
  res: ServerResponse,
  path: string,
  query: string,
  authorization: string | undefined,
  api: ApiOptions | undefined,
): Promise<void> {
  if (api === undefined) {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
    return;
  }

  const isAgentPath = path.startsWith("/api/agent/");
  const tokenToUse = isAgentPath && api.agentToken !== undefined ? api.agentToken : api.token;

  if (!isAllowedToken(authorization, tokenToUse)) {
    respond(res, 401, TEXT_PLAIN, "Unauthorized", { "Cache-Control": "no-store" });
    return;
  }

  if (isAgentPath) {
    const reportName = path.slice("/api/agent/".length);
    try {
      const result = await readAgentReport(api.dir, reportName, query);
      const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;
      respond(res, result.status, contentType, result.body, { "Cache-Control": "no-store" });
    } catch (err) {
      if (err instanceof DataFileError) {
        respond(res, 500, TEXT_PLAIN, err.message, { "Cache-Control": "no-store" });
      } else {
        respond(res, 500, TEXT_PLAIN, "Internal error", { "Cache-Control": "no-store" });
      }
    }
  } else if (path !== "/api/overview") {
    respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  } else {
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
}
```

Wait, let me re-read the spec more carefully:

"An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined."

So an agent path is defined as: path starts with "/api/agent/" AND api.agentToken is defined.

"An agent path must pass isAllowedToken(authorization, api.agentToken); every other path must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized"."

So if it's an agent path, use api.agentToken for auth. Otherwise use api.token.

"agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise."

So for agent paths, call readAgentReport with the path after "/api/agent/" and the query.

"path is not exactly "/api/overview": 404 "Not found"."

So if it's not an agent path and not "/api/overview", return 404.

Wait, but what about "/api/agent" (without trailing slash)? That wouldn't match "/api/agent/" so it would fall through to the overview check. Let me think...

"/api/agent" doesn't start with "/api/agent/" so it's not an agent path. It also doesn't equal "/api/overview" so it would be 404. That seems correct.

What about "/api/agent/?something"? That starts with "/api/agent/" so it's an agent path (assuming api.agentToken is defined). The path after "/api/agent/" would be "something" (without the trailing slash? No, the path after "/api/agent/" would be "?something"). Wait, the path is without the query, so "/api/agent/?something" would have path "/api/agent/" and query "?something". Hmm, but the brief says "path is the request path without its query". So if the URL is "/api/agent/?something", the path would be "/api/agent/" and the query would be "?something".

Actually wait, let me re-read: "path is the request path without its query: "/api" or starting with "/api/"."

So the path already has the query stripped. Good.

For the query extraction in handleRequest: "the text after the first "?" in req.url, or ""."

So if req.url is "/api/agent/report?foo=bar", the pathWithoutQuery is "/api/agent/report" and the query is "foo=bar".

Let me also check: what if req.url is "/api/agent/report?" (with trailing question mark)? Then pathWithoutQuery is "/api/agent/report" and query is "".

And what if req.url is "/api/agent/report?foo=bar&baz=qux"? Then query is "foo=bar&baz=qux".

Now let me also think about the edge case where path is exactly "/api/agent" (no trailing slash) and api.agentToken is defined. This doesn't start with "/api/agent/" so it's not an agent path. It's also not "/api/overview" so it's 404. That seems correct.

What about "/api/agent/" (just the prefix, no report name)? This starts with "/api/agent/" so it's an agent path. The path after "/api/agent/" would be "". So we'd call readAgentReport(api.dir, "", query). That seems fine.

Now for handleRequest, I need to extract the query:

```ts
const rawUrl = req.url ?? "";
const queryIndex = rawUrl.indexOf("?");
const pathWithoutQuery = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);
const query = queryIndex === -1 ? "" : rawUrl.slice(queryIndex + 1);
```

Wait, the brief says "the text after the first "?" in req.url, or ""." and "later "?" characters stay in the query". So if the URL is "/path?a=b?c=d", the pathWithoutQuery is "/path" and the query is "a=b?c=d". That's correct with indexOf.

Now let me also check: what about the respondToApi call in handleRequest. The brief says: "respondToApi is also given the query: the text after the first "?" in req.url, or ""."

So the call should be: `await respondToApi(res, pathWithoutQuery, query, req.headers.authorization, options.api);`

Now let me write the full handleRequest:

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

### Tool write_function

```
{"marker":"respond-to-api","code":"async function respondToApi(\n  res: ServerResponse,\n  path: string,\n  query: string,\n  authorization: string | undefined,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  const isAgentPath = path.startsWith(\"/api/agent/\");\n  const tokenToUse = isAgentPath && api.agentToken !== undefined ? api.agentToken : api.token;\n\n  if (!isAllowedToken(authorization, tokenToUse)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (isAgentPath) {\n    const reportName = path.slice(\"/api/agent/\".length);\n    try {\n      const result = await readAgentReport(api.dir, reportName, query);\n      const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n      respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n    } catch (err) {\n      if (err instanceof DataFileError) {\n        respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n      } else {\n        respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      }\n    }\n  } else if (path !== \"/api/overview\") {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n  } else {\n    try {\n      const overview = await readOverview(api.dir);\n      respond(res, 200, JSON_TYPE, JSON.stringify(overview), { \"Cache-Control\": \"no-store\" });\n    } catch (err) {\n      if (err instanceof DataFileError) {\n        respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n      } else {\n        respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      }\n    }\n  }\n}"}
```

→

```
OK: wrote 66 lines between the respond-to-api markers; still to write: handle-request
```

### Tool write_function

```
{"marker":"handle-request","code":"export async function handleRequest(\n  req: IncomingMessage,\n  res: ServerResponse,\n  options: { port: number; webRoot: string; api?: ApiOptions },\n): Promise<void> {\n  try {\n    // 1. Host and Origin checks\n    if (!isAllowedHost(req.headers.host, options.port) || !isAllowedOrigin(req.headers.origin, options.port)) {\n      respond(res, 403, TEXT_PLAIN, \"Forbidden\");\n      return;\n    }\n\n    // 2. Method check\n    const method = req.method;\n    if (method !== \"GET\" && method !== \"HEAD\") {\n      respond(res, 405, TEXT_PLAIN, \"Method not allowed\", { Allow: \"GET, HEAD\" });\n      return;\n    }\n\n    // 3. Drop query string\n    const rawUrl = req.url ?? \"\";\n    const queryIndex = rawUrl.indexOf(\"?\");\n    const pathWithoutQuery = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);\n    const query = queryIndex === -1 ? \"\" : rawUrl.slice(queryIndex + 1);\n\n    // Check if this is an /api request\n    if (pathWithoutQuery === \"/api\" || pathWithoutQuery.startsWith(\"/api/\")) {\n      await respondToApi(res, pathWithoutQuery, query, req.headers.authorization, options.api);\n      return;\n    }\n\n    // 4. Resolve static path\n    const staticPath = resolveStaticPath(options.webRoot, pathWithoutQuery);\n\n    if (staticPath === null) {\n      respond(res, 404, TEXT_PLAIN, \"Not found\");\n      return;\n    }\n\n    // Check file exists and is a file\n    let stats: { isFile: () => boolean };\n    try {\n      stats = await stat(staticPath);\n    } catch (err) {\n      if (\n        err instanceof Error &&\n        \"code\" in err &&\n        (err.code === \"ENOENT\" || err.code === \"EISDIR\" || err.code === \"ENOTDIR\" || err.code === \"ENAMETOOLONG\")\n      ) {\n        respond(res, 404, TEXT_PLAIN, \"Not found\");\n        return;\n      }\n      respond(res, 500, TEXT_PLAIN, \"Internal error\");\n      return;\n    }\n\n    if (!stats.isFile()) {\n      respond(res, 404, TEXT_PLAIN, \"Not found\");\n      return;\n    }\n\n    // 5. Read and serve the file\n    const fileContent = await readFile(staticPath);\n    const contentType = contentTypeFor(staticPath);\n    respond(res, 200, contentType, fileContent);\n  } catch (err) {\n    // Unexpected exception: try to send 500, or destroy if that fails\n    try {\n      respond(res, 500, TEXT_PLAIN, \"Internal error\");\n    } catch {\n      res.destroy();\n    }\n  }\n}"}
```

→

```
OK: wrote 91 lines between the handle-request markers; all functions written
```

## Stopped: every marker written
