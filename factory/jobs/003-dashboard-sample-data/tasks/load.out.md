# implement load

target: packages/web/src/load.ts
markers: load-overview

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, types, and constants I need to work with.

### Tool read_file

```
{"path":"packages/web/src/load.ts"}
```

→

```
    1  // Fetching the dashboard's data.
    2  import type { Overview } from "@finapp/shared/overview";
    3  
    4  export type LoadState =
    5    /** No token, or the server refused it. */
    6    | { status: "locked" }
    7    | { status: "loading" }
    8    | { status: "error"; message: string }
    9    | { status: "loaded"; overview: Overview };
   10  
   11  export const NOT_RUNNING = "The app isn't running. Start it with npm start.";
   12  
   13  // FACTORY:BEGIN load-overview
   14  /**
   15   * Requests "/api/overview" once with fetch, passing `signal` and the header
   16   * Authorization: "Bearer <token>". Resolves to:
   17   * - status 200: { status: "loaded", overview: the reply's JSON };
   18   * - status 401: { status: "locked" };
   19   * - any other status: { status: "error", message: the reply's text };
   20   * - fetch or reading the reply fails: { status: "error", message: NOT_RUNNING }.
   21   * Never rejects (also when aborted; the caller ignores the result then).
   22   */
   23  export async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {
   24    throw new Error("not implemented");
   25  }
   26  // FACTORY:END load-overview
```

### Tool read_file

```
{"path":"packages/web/src/load.test.ts"}
```

→

```
    1  import { afterEach, describe, expect, it, vi } from "vitest";
    2  import { loadOverview } from "./load.ts";
    3  
    4  const OVERVIEW = { accounts: [], transactions: [], cashFlow: [] };
    5  const NOT_RUNNING = "The app isn't running. Start it with npm start.";
    6  
    7  afterEach(() => vi.unstubAllGlobals());
    8  
    9  async function load(reply: () => Promise<Response>) {
   10    const fetchSpy = vi.fn(reply);
   11    vi.stubGlobal("fetch", fetchSpy);
   12    const signal = new AbortController().signal;
   13    return { state: await loadOverview("tok", signal), fetchSpy, signal };
   14  }
   15  
   16  describe("loadOverview", () => {
   17    it("asks once with the token and signal, and returns the Overview", async () => {
   18      const { state, fetchSpy, signal } = await load(async () => new Response(JSON.stringify(OVERVIEW)));
   19      expect(state).toEqual({ status: "loaded", overview: OVERVIEW });
   20      expect(fetchSpy).toHaveBeenCalledTimes(1);
   21      expect(fetchSpy).toHaveBeenCalledWith("/api/overview", { headers: { Authorization: "Bearer tok" }, signal });
   22    });
   23  
   24    it("is locked on 401", async () => {
   25      const { state } = await load(async () => new Response("Unauthorized", { status: 401 }));
   26      expect(state).toEqual({ status: "locked" });
   27    });
   28  
   29    it.each([403, 404, 500])("gives the reply text on %d", async (status) => {
   30      const { state } = await load(async () => new Response("it broke", { status }));
   31      expect(state).toEqual({ status: "error", message: "it broke" });
   32    });
   33  
   34    it("says the app isn't running when the request fails", async () => {
   35      const { state } = await load(async () => {
   36        throw new TypeError("fetch failed");
   37      });
   38      expect(state).toEqual({ status: "error", message: NOT_RUNNING });
   39    });
   40  
   41    it("does the same when the reply can't be read", async () => {
   42      const { state } = await load(async () => new Response("{cut off"));
   43      expect(state).toEqual({ status: "error", message: NOT_RUNNING });
   44    });
   45  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the full context. Let me implement the `loadOverview` function:

1. It calls `fetch("/api/overview", { headers: { Authorization: `Bearer ${token}` }, signal })`
2. On status 200: parse JSON and return `{ status: "loaded", overview: the reply's JSON }`
3. On status 401: return `{ status: "locked" }`
4. On any other status: return `{ status: "error", message: the reply's text }`
5. On fetch failure or JSON parse failure: return `{ status: "error", message: NOT_RUNNING }`
6. Never rejects

The tests show:
- It should call fetch exactly once with the right arguments
- 200 returns loaded state
- 401 returns locked state
- 403, 404, 500 return error with reply text
- fetch throwing (TypeError) returns error with NOT_RUNNING
- Response that can't be JSON-parsed (like "{cut off") returns error with NOT_RUNNING

Let me write the implementation:

### Tool write_function

```
{"marker":"load-overview","code":"// FACTORY:BEGIN load-overview\n/**\n * Requests \"/api/overview\" once with fetch, passing `signal` and the header\n * Authorization: \"Bearer <token>\". Resolves to:\n * - status 200: { status: \"loaded\", overview: the reply's JSON };\n * - status 401: { status: \"locked\" };\n * - any other status: { status: \"error\", message: the reply's text };\n * - fetch or reading the reply fails: { status: \"error\", message: NOT_RUNNING }.\n * Never rejects (also when aborted; the caller ignores the result then).\n */\nexport async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {\n  try {\n    const response = await fetch(\"/api/overview\", {\n      headers: { Authorization: `Bearer ${token}` },\n      signal,\n    });\n\n    if (response.status === 200) {\n      const overview: Overview = await response.json();\n      return { status: \"loaded\", overview };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}\n// FACTORY:END load-overview"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to exclude the FACTORY marker lines from the code. Let me write it again without them.

### Tool write_function

```
{"marker":"load-overview","code":"/**\n * Requests \"/api/overview\" once with fetch, passing `signal` and the header\n * Authorization: \"Bearer <token>\". Resolves to:\n * - status 200: { status: \"loaded\", overview: the reply's JSON };\n * - status 401: { status: \"locked\" };\n * - any other status: { status: \"error\", message: the reply's text };\n * - fetch or reading the reply fails: { status: \"error\", message: NOT_RUNNING }.\n * Never rejects (also when aborted; the caller ignores the result then).\n */\nexport async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {\n  try {\n    const response = await fetch(\"/api/overview\", {\n      headers: { Authorization: `Bearer ${token}` },\n      signal,\n    });\n\n    if (response.status === 200) {\n      const overview: Overview = await response.json();\n      return { status: \"loaded\", overview };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 31 lines between the load-overview markers; all functions written
```

## Stopped: every marker written
