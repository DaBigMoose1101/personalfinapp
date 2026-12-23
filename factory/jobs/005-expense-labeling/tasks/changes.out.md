# implement changes

target: packages/web/src/changes.ts
markers: use-changes

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, types, and imports.

### Tool read_file

```
{"path":"packages/web/src/changes.ts"}
```

→

```
    1  // Saving the user's changes, one at a time, and saying how it went.
    2  import type { Overview } from "@finapp/shared/overview";
    3  import { useRef, useState } from "react";
    4  import { postChange } from "./load.ts";
    5  
    6  /** Sends one change to the server: a path such as "/api/label" and its JSON body. */
    7  export type Change = (path: string, body: unknown) => void;
    8  
    9  export type SaveState =
   10    | { status: "idle" }
   11    | { status: "saving" }
   12    | { status: "saved" }
   13    | { status: "error"; message: string };
   14  
   15  // FACTORY:BEGIN use-changes
   16  /**
   17   * A React hook. `save` starts as { status: "idle" }. `change(path, body)`:
   18   * - does nothing if `token` is null, or while an earlier change is still being saved (track that
   19   *   with a useRef flag, so two calls before a re-render still send only one request);
   20   * - else sets save to "saving" and calls postChange(token, path, body). When it resolves, clears
   21   *   the flag and: "loaded": onOverview(overview), save "saved"; "locked": onLocked(), save "idle";
   22   *   "error": save { status: "error", message }.
   23   * The next change replaces an error.
   24   */
   25  export function useChanges(
   26    token: string | null,
   27    onOverview: (overview: Overview) => void,
   28    onLocked: () => void,
   29  ): { save: SaveState; change: Change } {
   30    throw new Error("not implemented");
   31  }
   32  // FACTORY:END use-changes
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
   54    try {
   55      const response = await fetch(path, {
   56        method: "POST",
   57        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
   58        body: JSON.stringify(body),
   59      });
   60  
   61      if (response.status === 200) {
   62        const overview: Overview = await response.json();
   63        return { status: "loaded", overview };
   64      }
   65  
   66      if (response.status === 401) {
   67        return { status: "locked" };
   68      }
   69  
   70      const text = await response.text();
   71      return { status: "error", message: text };
   72    } catch {
   73      return { status: "error", message: NOT_RUNNING };
   74    }
   75  }
   76  // FACTORY:END post-change
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the structure. Let me implement the `useChanges` hook:

1. It needs to use `useRef` for:
   - A flag to track if a change is currently being saved (to prevent duplicate requests)
2. It needs to use `useState` for the `SaveState`
3. The `change` function:
   - Does nothing if `token` is null
   - Does nothing if already saving (flag is true)
   - Otherwise sets save to "saving", sets the flag, calls `postChange`, then handles the result
   - On "loaded": calls `onOverview(overview)`, sets save to "saved"
   - On "locked": calls `onLocked()`, sets save to "idle"
   - On "error": sets save to `{ status: "error", message }`
   - The flag is cleared after handling

Let me write the implementation:

```ts
export function useChanges(
  token: string | null,
  onOverview: (overview: Overview) => void,
  onLocked: () => void,
): { save: SaveState; change: Change } {
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const savingRef = useRef(false);

  const change: Change = (path, body) => {
    if (token === null || savingRef.current) return;
    savingRef.current = true;
    setSave({ status: "saving" });
    postChange(token, path, body).then((result) => {
      savingRef.current = false;
      if (result.status === "loaded") {
        onOverview(result.overview);
        setSave({ status: "saved" });
      } else if (result.status === "locked") {
        onLocked();
        setSave({ status: "idle" });
      } else {
        setSave({ status: "error", message: result.message });
      }
    });
  };

  return { save, change };
}
```

This looks correct. Let me verify against the constraints:
- Uses `useRef` for the flag ✓
- Sets flag before the request starts ✓
- Does nothing if token is null ✓
- Does nothing while saving ✓
- Sets save to "saving" ✓
- Handles all three result states ✓
- The next change replaces an error (since we just call `setSave` which replaces) ✓
- Only uses imports already in the file ✓
- No new top-level functions ✓

### Tool write_function

```
{"marker":"use-changes","code":"export function useChanges(\n  token: string | null,\n  onOverview: (overview: Overview) => void,\n  onLocked: () => void,\n): { save: SaveState; change: Change } {\n  const [save, setSave] = useState<SaveState>({ status: \"idle\" });\n  const savingRef = useRef(false);\n\n  const change: Change = (path, body) => {\n    if (token === null || savingRef.current) return;\n    savingRef.current = true;\n    setSave({ status: \"saving\" });\n    postChange(token, path, body).then((result) => {\n      savingRef.current = false;\n      if (result.status === \"loaded\") {\n        onOverview(result.overview);\n        setSave({ status: \"saved\" });\n      } else if (result.status === \"locked\") {\n        onLocked();\n        setSave({ status: \"idle\" });\n      } else {\n        setSave({ status: \"error\", message: result.message });\n      }\n    });\n  };\n\n  return { save, change };\n}"}
```

→

```
OK: wrote 37 lines between the use-changes markers; all functions written
```

## Stopped: every marker written
