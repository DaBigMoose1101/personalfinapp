target: packages/server/src/server.ts
markers: respond-to-api

## Functions

### respond-to-api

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
 * One more case, after the agent paths and before the overview: `path` exactly "/api/revision":
 * 200, JSON_TYPE, JSON.stringify({ revision: currentRevision() }), with no-store like every reply.
 * It reads no data, so it works when a data file is damaged.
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
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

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

## Context

`currentRevision()` is imported from queue.ts. Change nothing else about the current body: add only the /api/revision branch.

## Tests

packages/server/src/charts-http.test.ts (revision tests); api.test.ts and agent-http.test.ts must still pass.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

