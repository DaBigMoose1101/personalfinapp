# implement load

target: packages/web/src/load.ts
markers: load-revision

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code style and imports, and then look at the test file to understand what's expected.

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
   13  /**
   14   * Requests "/api/overview" once with fetch, passing `signal` and the header
   15   * Authorization: "Bearer <token>". Resolves to:
   16   * - status 200: { status: "loaded", overview: the reply's JSON };
   17   * - status 401: { status: "locked" };
   18   * - any other status: { status: "error", message: the reply's text };
   19   * - fetch or reading the reply fails: { status: "error", message: NOT_RUNNING }.
   20   * Never rejects (also when aborted; the caller ignores the result then).
   21   */
   22  export async function loadOverview(token: string, signal: AbortSignal): Promise<LoadState> {
   23    try {
   24      const response = await fetch("/api/overview", {
   25        headers: { Authorization: `Bearer ${token}` },
   26        signal,
   27      });
   28  
   29      if (response.status === 200) {
   30        const overview: Overview = await response.json();
   31        return { status: "loaded", overview };
   32      }
   33  
   34      if (response.status === 401) {
   35        return { status: "locked" };
   36      }
   37  
   38      const text = await response.text();
   39      return { status: "error", message: text };
   40    } catch {
   41      return { status: "error", message: NOT_RUNNING };
   42    }
   43  }
   44  
   45  /**
   46   * Makes one change: POSTs JSON.stringify(body) to `path` (such as "/api/label") with the headers
   47   * Authorization: "Bearer <token>" and "Content-Type": "application/json". The result follows
   48   * loadOverview's rules: 200 gives { status: "loaded", overview: the reply's JSON }; 401
   49   * { status: "locked" }; any other status { status: "error", message: the reply's text }; fetch or
   50   * reading the reply failing { status: "error", message: NOT_RUNNING }. Never rejects.
   51   */
   52  export async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {
   53    try {
   54      const response = await fetch(path, {
   55        method: "POST",
   56        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
   57        body: JSON.stringify(body),
   58      });
   59  
   60      if (response.status === 200) {
   61        const overview: Overview = await response.json();
   62        return { status: "loaded", overview };
   63      }
   64  
   65      if (response.status === 401) {
   66        return { status: "locked" };
   67      }
   68  
   69      const text = await response.text();
   70      return { status: "error", message: text };
   71    } catch {
   72      return { status: "error", message: NOT_RUNNING };
   73    }
   74  }
   75  
   76  // FACTORY:BEGIN load-revision
   77  /**
   78   * Requests "/api/revision" once with fetch, passing `signal` and the header
   79   * Authorization: "Bearer <token>". Status 200: the `revision` of the reply's JSON (null if it is
   80   * not a number). Status 401: "locked". Any other status, or fetch or reading the reply failing
   81   * (also when aborted): null. Never rejects.
   82   */
   83  export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
   84    throw new Error("not implemented");
   85  }
   86  // FACTORY:END load-revision
```

### Tool read_file

```
{"path":"packages/web/src/live.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC10: the dashboard notices changes made elsewhere.
    3  import type { Overview, OverviewChart } from "@finapp/shared/overview";
    4  import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  import { loadRevision } from "./load.ts";
    8  
    9  const TOKEN = "ab".repeat(32);
   10  
   11  const chart = (id: string, title: string): OverviewChart => ({
   12    id,
   13    spec: { title, type: "bar", show: ["out"], groupBy: "month", months: 12 },
   14    data: { months: { from: "2026-12", to: "2026-12" }, points: [{ name: "2026-12", cents: [100] }], rest: null },
   15  });
   16  
   17  const overview = (revision: number, charts: OverviewChart[] = []): Overview => ({
   18    revision,
   19    charts,
   20    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
   21    transactions: [{
   22      id: "t1", accountId: "chk", date: "2026-12-01", amountCents: -100, description: "SHOP", merchant: "Shop",
   23      pending: false, pendingTransactionId: null, category: "dining",
   24    }],
   25    categories: [],
   26    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 100, netCents: -100 }],
   27    spending: [],
   28    rules: [],
   29    ruleProposals: [],
   30  });
   31  
   32  /** What the server answers now; a test changes these. */
   33  let current: Overview;
   34  let revision: () => Response;
   35  let posted: () => Response;
   36  let hidden = false;
   37  
   38  const json = (value: unknown) => new Response(JSON.stringify(value));
   39  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   40  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length;
   41  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
   42  
   43  beforeEach(() => {
   44    vi.useFakeTimers();
   45    vi.setSystemTime(new Date(2026, 11, 22, 12));
   46    current = overview(1);
   47    revision = () => json({ revision: current.revision });
   48    posted = () => json(current);
   49    hidden = false;
   50    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
   51    fetchMock.mockReset();
   52    fetchMock.mockImplementation(async (url, init) => {
   53      if (init.method === "POST") return posted();
   54      return url === "/api/revision" ? revision() : json(current);
   55    });
   56    vi.stubGlobal("fetch", fetchMock);
   57  });
   58  afterEach(() => {
   59    cleanup();
   60    vi.restoreAllMocks();
   61    vi.unstubAllGlobals();
   62    vi.useRealTimers();
   63  });
   64  
   65  async function open() {
   66    const view = render(<App token={TOKEN} />);
   67    await wait(0);
   68    screen.getByRole("heading", { level: 2, name: "Transactions" });
   69    return view;
   70  }
   71  const shows = (title: string) => screen.queryByRole("img", { name: title }) !== null;
   72  
   73  describe("loadRevision", () => {
   74    const load = () => loadRevision(TOKEN, new AbortController().signal);
   75  
   76    it("sends the token and reads the number", async () => {
   77      current = overview(7);
   78      expect(await load()).toBe(7);
   79      expect(fetchMock.mock.calls[0]![1].headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
   80    });
   81  
   82    it("gives locked for 401 and null for anything else, never rejecting", async () => {
   83      revision = () => new Response("Unauthorized", { status: 401 });
   84      expect(await load()).toBe("locked");
   85      for (const reply of [() => new Response("x", { status: 500 }), () => new Response("not json"), () => json({ revision: "2" })]) {
   86        revision = reply;
   87        expect(await load()).toBeNull();
   88      }
   89      r
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements for `loadRevision`:

1. It makes a single fetch to "/api/revision" with the Authorization header and signal.
2. Status 200: returns the `revision` from the JSON response, but only if it's a number. If it's not a number, return null.
3. Status 401: return "locked".
4. Any other status, or fetch/reading failure (including abort): return null.
5. Never rejects.

Looking at the tests:
- "sends the token and reads the number": expects 7 when revision is 7, and checks the Authorization header.
- "gives locked for 401 and null for anything else, never rejecting": 
  - 401 → "locked"
  - 500 → null
  - "not json" response → null
  - json with revision: "2" (string, not number) → null
  - fetch throws TypeError → null

Let me write the implementation following the style of `loadOverview` but adapted for `loadRevision`'s different return type.

```ts
export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
  try {
    const response = await fetch("/api/revision", {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });

    if (response.status === 200) {
      const data = await response.json();
      if (typeof data.revision === "number") {
        return data.revision;
      }
      return null;
    }

    if (response.status === 401) {
      return "locked";
    }

    return null;
  } catch {
    return null;
  }
}
```

This handles all the cases:
- Status 200: parse JSON, check if `revision` is a number, return it or null.
- Status 401: return "locked".
- Any other status: return null.
- Fetch or JSON reading failure: catch block returns null.

### Tool write_function

```
{"marker":"load-revision","code":"// FACTORY:BEGIN load-revision\n/**\n * Requests \"/api/revision\" once with fetch, passing `signal` and the header\n * Authorization: \"Bearer <token>\". Status 200: the `revision` of the reply's JSON (null if it is\n * not a number). Status 401: \"locked\". Any other status, or fetch or reading the reply failing\n * (also when aborted): null. Never rejects.\n */\nexport async function loadRevision(token: string, signal: AbortSignal): Promise<number | \"locked\" | null> {\n  try {\n    const response = await fetch(\"/api/revision\", {\n      headers: { Authorization: `Bearer ${token}` },\n      signal,\n    });\n\n    if (response.status === 200) {\n      const data = await response.json();\n      if (typeof data.revision === \"number\") {\n        return data.revision;\n      }\n      return null;\n    }\n\n    if (response.status === 401) {\n      return \"locked\";\n    }\n\n    return null;\n  } catch {\n    return null;\n  }\n}\n// FACTORY:END load-revision"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without those comments.

### Tool write_function

```
{"marker":"load-revision","code":"/**\n * Requests \"/api/revision\" once with fetch, passing `signal` and the header\n * Authorization: \"Bearer <token>\". Status 200: the `revision` of the reply's JSON (null if it is\n * not a number). Status 401: \"locked\". Any other status, or fetch or reading the reply failing\n * (also when aborted): null. Never rejects.\n */\nexport async function loadRevision(token: string, signal: AbortSignal): Promise<number | \"locked\" | null> {\n  try {\n    const response = await fetch(\"/api/revision\", {\n      headers: { Authorization: `Bearer ${token}` },\n      signal,\n    });\n\n    if (response.status === 200) {\n      const data = await response.json();\n      if (typeof data.revision === \"number\") {\n        return data.revision;\n      }\n      return null;\n    }\n\n    if (response.status === 401) {\n      return \"locked\";\n    }\n\n    return null;\n  } catch {\n    return null;\n  }\n}"}
```

→

```
OK: wrote 30 lines between the load-revision markers; all functions written
```

## Stopped: every marker written
