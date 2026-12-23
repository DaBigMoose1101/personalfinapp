# implement server

target: packages/server/src/server.ts
markers: respond-to-api

## Turn 1 (tool_calls)

### Thinking

The user wants me to update the `respondToApi` function in `packages/server/src/server.ts` to add a new case for `/api/revision`.

Let me understand the requirements:
1. The function already has logic for:
   - `api` is undefined: 404
   - Agent paths: `/api/agent/...` with token check
   - Other paths: 404 if not `/api/overview`
   - `/api/overview`: reads and returns overview

2. I need to add a new case for `/api/revision`:
   - After agent paths and before the overview check
   - `path` exactly "/api/revision"
   - Returns 200, JSON_TYPE, `JSON.stringify({ revision: currentRevision() })`
   - Uses "Cache-Control": "no-store"
   - Reads no data, works even when data files are damaged

3. The existing code structure should be preserved, just adding the revision branch.

Looking at the existing code structure:
```ts
if (api === undefined) {
  // 404
  return;
}

const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
const tokenToUse = isAgentPath && api.agentToken !== undefined ? api.agentToken : api.token;

if (!isAllowedToken(authorization, tokenToUse)) {
  // 401
  return;
}

if (isAgentPath) {
  // agent path handling
} else if (path !== "/api/overview") {
  // 404
} else {
  // overview handling
}
```

I need to add the revision check between the agent path handling and the overview check. The structure should be:

```ts
if (api === undefined) {
  respond(res, 404, TEXT_PLAIN, "Not found", { "Cache-Control": "no-store" });
  return;
}

const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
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
} else if (path === "/api/revision") {
  respond(res, 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), { "Cache-Control": "no-store" });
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
```

Wait, I need to check if `currentRevision` is already imported in the file. The brief says "currentRevision() is imported from queue.ts". Let me check the target file to see the imports.

Let me read the file first to see the current state and imports.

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
    6  import { applyChange, CHANGE_PATHS } from "./change-api.ts";
    7  import { isAllowedHost, isAllowedOrigin, isAllowedToken } from "./guard.ts";
    8  import { readOverview } from "./overview.ts";
    9  import { currentRevision } from "./queue.ts";
   10  import { contentTypeFor, resolveStaticPath } from "./static.ts";
   11  import { DataFileError } from "./storage.ts";
   12  
   13  export type RunningServer = {
   14    host: string;
   15    port: number;
   16    url: string;
   17    close(): Promise<void>;
   18  };
   19  
   20  /**
   21   * What /api needs: the token the dashboard's requests must carry, the data set directory to
   22   * read, and optionally the agent's token, which opens only /api/agent/.
   23   */
   24  export type ApiOptions = { token: string; dir: string; agentToken?: string };
   25  
   26  const SECURITY_HEADERS = {
   27    "Content-Security-Policy":
   28      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
   29    "X-Content-Type-Options": "nosniff",
   30    "Referrer-Policy": "no-referrer",
   31    "Cache-Control": "no-cache",
   32  };
   33  
   34  /** The largest request body a change may send. */
   35  const MAX_BODY_BYTES = 256 * 1024;
   36  
   37  const TEXT_PLAIN = "text/plain; charset=utf-8";
   38  const JSON_TYPE = "application/json; charset=utf-8";
   39  
   40  /**
   41   * Sends one complete response: the given status, every header in SECURITY_HEADERS,
   42   * Content-Type, Content-Length (the body's length in bytes) and any `extraHeaders`,
   43   * then ends the response with `body`. Never adds CORS headers. No special case for
   44   * HEAD is needed: Node's ServerResponse drops the body of a HEAD response itself.
   45   */
   46  function respond(
   47    res: ServerResponse,
   48    status: number,
   49    contentType: string,
   50    body: string | Buffer,
   51    extraHeaders: Record<string, string> = {},
   52  ): void {
   53    const headers = {
   54      ...SECURITY_HEADERS,
   55      "Content-Type": contentType,
   56      "Content-Length": Buffer.byteLength(body),
   57      ...extraHeaders,
   58    };
   59    res.writeHead(status, headers);
   60    res.end(body);
   61  }
   62  
   63  // FACTORY:BEGIN respond-to-api
   64  /**
   65   * Answers one /api request that has already passed the Host, Origin and method checks. `path`
   66   * is the request path without its query: "/api" or starting with "/api/". `query` is the text
   67   * after the first "?" of the request URL, or "". Cases, in order:
   68   * - `api` is undefined: 404 "Not found".
   69   * - An agent path is one that starts with "/api/agent/" while api.agentToken !== undefined.
   70   *   An agent path must pass isAllowedToken(authorization, api.agentToken); every other path
   71   *   must pass isAllowedToken(authorization, api.token). Otherwise: 401 "Unauthorized".
   72   * - agent path: readAgentReport(api.dir, <path after "/api/agent/">, query). Reply with its
   73   *   status and body: JSON_TYPE for 200, TEXT_PLAIN otherwise.
   74   * - `path` is not exactly "/api/overview": 404 "Not found".
   75   * - success: 200, JSON_TYPE, JSON.stringify of readOverview(api.dir).
   76   * For both reports and the overview: a rejection with a DataFileError gives 500 with that
   77   * error's message; any other failure 500 "Internal error".
   78   * The data is read on every call. Errors are TEXT_PLAIN. Every reply is sent with respond() and
   79   * the extra header "Cache-Control": "no-store" (which replaces the one in SECURITY_HEADERS).
   80   * Never rejects. Logs nothing.
   81   * One more case, after the agent paths an
```

## Turn 2 (tool_calls)

### Thinking

Now I can see the file. The `currentRevision` function is already imported on line 9 from `./queue.ts`. The function stub is between lines 63-94 (FACTORY markers).

I need to replace the body of `respondToApi` with the implementation that includes the new `/api/revision` case. The structure should be:

1. Check if `api` is undefined → 404
2. Determine if it's an agent path and check token
3. Handle agent paths
4. Handle `/api/revision` (new case)
5. Handle `/api/overview`
6. Default to 404

Let me write the complete function:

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

  const isAgentPath = path.startsWith("/api/agent/") && api.agentToken !== undefined;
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
  } else if (path === "/api/revision") {
    respond(res, 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), { "Cache-Control": "no-store" });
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

This matches the requirements:
- `/api/revision` comes after agent paths and before the overview check
- It returns 200, JSON_TYPE, `JSON.stringify({ revision: currentRevision() })`
- Uses "Cache-Control": "no-store"
- Reads no data

Let me write this function.

### Tool write_function

```
{"marker":"respond-to-api","code":"async function respondToApi(\n  res: ServerResponse,\n  path: string,\n  query: string,\n  authorization: string | undefined,\n  api: ApiOptions | undefined,\n): Promise<void> {\n  if (api === undefined) {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  const isAgentPath = path.startsWith(\"/api/agent/\") && api.agentToken !== undefined;\n  const tokenToUse = isAgentPath && api.agentToken !== undefined ? api.agentToken : api.token;\n\n  if (!isAllowedToken(authorization, tokenToUse)) {\n    respond(res, 401, TEXT_PLAIN, \"Unauthorized\", { \"Cache-Control\": \"no-store\" });\n    return;\n  }\n\n  if (isAgentPath) {\n    const reportName = path.slice(\"/api/agent/\".length);\n    try {\n      const result = await readAgentReport(api.dir, reportName, query);\n      const contentType = result.status === 200 ? JSON_TYPE : TEXT_PLAIN;\n      respond(res, result.status, contentType, result.body, { \"Cache-Control\": \"no-store\" });\n    } catch (err) {\n      if (err instanceof DataFileError) {\n        respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n      } else {\n        respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      }\n    }\n  } else if (path === \"/api/revision\") {\n    respond(res, 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), { \"Cache-Control\": \"no-store\" });\n  } else if (path !== \"/api/overview\") {\n    respond(res, 404, TEXT_PLAIN, \"Not found\", { \"Cache-Control\": \"no-store\" });\n  } else {\n    try {\n      const overview = await readOverview(api.dir);\n      respond(res, 200, JSON_TYPE, JSON.stringify(overview), { \"Cache-Control\": \"no-store\" });\n    } catch (err) {\n      if (err instanceof DataFileError) {\n        respond(res, 500, TEXT_PLAIN, err.message, { \"Cache-Control\": \"no-store\" });\n      } else {\n        respond(res, 500, TEXT_PLAIN, \"Internal error\", { \"Cache-Control\": \"no-store\" });\n      }\n    }\n  }\n}"}
```

→

```
OK: wrote 71 lines between the respond-to-api markers; all functions written
```

## Stopped: every marker written
