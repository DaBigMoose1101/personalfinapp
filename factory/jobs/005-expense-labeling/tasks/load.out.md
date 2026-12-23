# implement load

target: packages/web/src/load.ts
markers: post-change

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code, types, and constants I need to work with.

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
   45  // FACTORY:BEGIN post-change
   46  /**
   47   * Makes one change: POSTs JSON.stringify(body) to `path` (such as "/api/label") with the headers
   48   * Authorization: "Bearer <token>" and "Content-Type": "application/json". The result follows
   49   * loadOverview's rules: 200 gives { status: "loaded", overview: the reply's JSON }; 401
   50   * { status: "locked" }; any other status { status: "error", message: the reply's text }; fetch or
   51   * reading the reply failing { status: "error", message: NOT_RUNNING }. Never rejects.
   52   */
   53  export async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {
   54    throw new Error("not implemented");
   55  }
   56  // FACTORY:END post-change
```

### Tool read_file

```
{"path":"packages/web/src/changes.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC11: changing categories and rules from the dashboard.
    3  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    4  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  import { postChange } from "./load.ts";
    8  
    9  const TOKEN = "ab".repeat(32);
   10  const NOT_RUNNING = "The app isn't running. Start it with npm start.";
   11  const HOSTILE = "<img src=x>";
   12  
   13  const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
   14    id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100, description: `BANK ${n}`,
   15    merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, category: "dining", ...fields,
   16  });
   17  const spent = (month: string, total: string, category: "dining" | "travel" | null) => ({
   18    month, total, groups: [{ category, amount: total, share: "100.0%", count: 1 }],
   19  });
   20  
   21  const BEFORE: Overview = {
   22    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
   23    transactions: [tx(1), tx(2, { category: null, merchant: null, description: "" })],
   24    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 200, netCents: -200 }],
   25    spending: [spent("2026-12", "$2.00", "dining"), spent("2026-11", "$7.00", null), { month: "2026-10", total: "$0.00", groups: [] }],
   26    rules: [{ merchant: "Old Shop", category: "fees", matching: 1 }],
   27    ruleProposals: [{ id: "p1", merchant: HOSTILE, category: "card_payment", matching: 2, changing: 1 }],
   28  };
   29  const AFTER: Overview = {
   30    ...BEFORE,
   31    transactions: [tx(1, { category: "travel" }), BEFORE.transactions[1]!],
   32    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 900, netCents: -900 }],
   33    spending: [spent("2026-12", "$9.00", "travel"), spent("2026-11", "$8.00", "travel")],
   34    rules: [],
   35    ruleProposals: [],
   36  };
   37  
   38  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   39  const json = (value: unknown) => new Response(JSON.stringify(value));
   40  /** Answers the load with `overview`, and each POST with `reply`. */
   41  function serve(overview: Overview, reply: () => Promise<Response>) {
   42    fetchMock.mockImplementation(async (_url, init) => (init.method === "POST" ? reply() : json(overview)));
   43  }
   44  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   45  
   46  beforeEach(() => {
   47    vi.useFakeTimers({ toFake: ["Date"] });
   48    vi.setSystemTime(new Date(2026, 11, 22, 12));
   49    fetchMock.mockReset();
   50    vi.stubGlobal("fetch", fetchMock);
   51  });
   52  afterEach(() => {
   53    cleanup();
   54    vi.unstubAllGlobals();
   55    vi.useRealTimers();
   56  });
   57  
   58  async function open(overview = BEFORE, reply: () => Promise<Response> = async () => json(AFTER)) {
   59    serve(overview, reply);
   60    const view = render(<App token={TOKEN} />);
   61    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   62    return view;
   63  }
   64  const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
   65  const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
   66  const first = () => select("Category for Shop 1, Dec 1, 2026");
   67  const choose = async (element: HTMLSelectElement, value: string) => {
   68    fireEvent.change(element, { target: { value } });
   69    await settle();
   70  };
   71  const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
   72  const live = (container: HTMLElement) => contai
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture. I need to implement `postChange` in `packages/web/src/load.ts`. Looking at the test and the doc comment:

1. It POSTs `JSON.stringify(body)` to `path`
2. Headers: `Authorization: "Bearer <token>"` and `Content-Type: "application/json"`
3. Response handling:
   - 200: `{ status: "loaded", overview: the reply's JSON }`
   - 401: `{ status: "locked" }`
   - Other status: `{ status: "error", message: the reply's text }`
   - Fetch or reading reply fails: `{ status: "error", message: NOT_RUNNING }`
4. Never rejects

The test at line 216-218 confirms:
- `fetch` called with the path and `{ method: "POST", headers: { Authorization: "Bearer tok", "Content-Type": "application/json" }, body: '{"a":1}' }`

Let me implement this following the same pattern as `loadOverview`:

### Tool write_function

```
{"marker":"post-change","code":"// FACTORY:BEGIN post-change\n/**\n * Makes one change: POSTs JSON.stringify(body) to `path` (such as \"/api/label\") with the headers\n * Authorization: \"Bearer <token>\" and \"Content-Type\": \"application/json\". The result follows\n * loadOverview's rules: 200 gives { status: \"loaded\", overview: the reply's JSON }; 401\n * { status: \"locked\" }; any other status { status: \"error\", message: the reply's text }; fetch or\n * reading the reply failing { status: \"error\", message: NOT_RUNNING }. Never rejects.\n */\nexport async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {\n  try {\n    const response = await fetch(path, {\n      method: \"POST\",\n      headers: { Authorization: `Bearer ${token}`, \"Content-Type\": \"application/json\" },\n      body: JSON.stringify(body),\n    });\n\n    if (response.status === 200) {\n      const overview: Overview = await response.json();\n      return { status: \"loaded\", overview };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}\n// FACTORY:END post-change"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"post-change","code":"/**\n * Makes one change: POSTs JSON.stringify(body) to `path` (such as \"/api/label\") with the headers\n * Authorization: \"Bearer <token>\" and \"Content-Type\": \"application/json\". The result follows\n * loadOverview's rules: 200 gives { status: \"loaded\", overview: the reply's JSON }; 401\n * { status: \"locked\" }; any other status { status: \"error\", message: the reply's text }; fetch or\n * reading the reply failing { status: \"error\", message: NOT_RUNNING }. Never rejects.\n */\nexport async function postChange(token: string, path: string, body: unknown): Promise<LoadState> {\n  try {\n    const response = await fetch(path, {\n      method: \"POST\",\n      headers: { Authorization: `Bearer ${token}`, \"Content-Type\": \"application/json\" },\n      body: JSON.stringify(body),\n    });\n\n    if (response.status === 200) {\n      const overview: Overview = await response.json();\n      return { status: \"loaded\", overview };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 30 lines between the post-change markers; all functions written
```

## Stopped: every marker written
