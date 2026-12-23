# implement save-status

target: packages/web/src/SaveStatus.tsx
markers: save-status

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the context. I need to:
1. Read the target file `packages/web/src/SaveStatus.tsx`
2. Read `packages/web/src/changes.ts` to understand `SaveState`
3. Read the test file to understand what's expected

Let me begin.

### Tool read_file

```
{"path":"packages/web/src/SaveStatus.tsx"}
```

→

```
    1  import type { ReactElement } from "react";
    2  import type { SaveState } from "./changes.ts";
    3  
    4  // FACTORY:BEGIN save-status
    5  /**
    6   * The line that stays at the bottom of the window:
    7   * <div className="save-line">
    8   *   <p aria-live="polite">  "Saving..." while saving, "Saved" when saved, else empty
    9   *   <p role="alert">{message}</p>, only for an error
   10   * </div>
   11   * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role
   12   * (in particular not role="status").
   13   */
   14  export function SaveStatus({ save }: { save: SaveState }): ReactElement {
   15    throw new Error("not implemented");
   16  }
   17  // FACTORY:END save-status
```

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
   30    const [save, setSave] = useState<SaveState>({ status: "idle" });
   31    const savingRef = useRef(false);
   32  
   33    const change: Change = (path, body) => {
   34      if (token === null || savingRef.current) return;
   35      savingRef.current = true;
   36      setSave({ status: "saving" });
   37      postChange(token, path, body).then((result) => {
   38        savingRef.current = false;
   39        if (result.status === "loaded") {
   40          onOverview(result.overview);
   41          setSave({ status: "saved" });
   42        } else if (result.status === "locked") {
   43          onLocked();
   44          setSave({ status: "idle" });
   45        } else {
   46          setSave({ status: "error", message: result.message });
   47        }
   48      });
   49    };
   50  
   51    return { save, change };
   52  }
   53  // FACTORY:END use-changes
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

Now I have a clear picture of what's needed. Let me analyze the requirements:

1. The `SaveStatus` component takes a `save` prop of type `SaveState`
2. `SaveState` can be:
   - `{ status: "idle" }` - show empty text for aria-live paragraph
   - `{ status: "saving" }` - show "Saving..." for aria-live paragraph
   - `{ status: "saved" }` - show "Saved" for aria-live paragraph
   - `{ status: "error"; message: string }` - show empty text for aria-live paragraph AND show error message in a `<p role="alert">` element

3. The structure should be:
```tsx
<div className="save-line">
  <p aria-live="polite">{text}</p>
  {error case: <p role="alert">{message}</p>}
</div>
```

4. The aria-live paragraph is always rendered, has no role attribute (not even role="status")
5. The error paragraph is only rendered when status is "error"

Let me check the tests:
- Line 105: `expect(live(container).textContent).toBe("Saved");` - after successful save
- Line 106: `expect(live(container).getAttribute("role")).toBeNull();` - no role attribute
- Line 114: `expect(screen.getByRole("alert").textContent).toBe("That transaction no longer exists.");` - error message
- Line 126: `expect(live(container).textContent).toBe("Saving...");` - while saving

So the implementation is:
- When status is "saving": aria-live text is "Saving..."
- When status is "saved": aria-live text is "Saved"
- When status is "idle" or "error": aria-live text is empty string ""
- When status is "error": also render `<p role="alert">{message}</p>`

Let me write the function.

### Tool write_function

```
{"marker":"save-status","code":"// FACTORY:BEGIN save-status\n/**\n * The line that stays at the bottom of the window:\n * <div className=\"save-line\">\n *   <p aria-live=\"polite\">  \"Saving...\" while saving, \"Saved\" when saved, else empty\n *   <p role=\"alert\">{message}</p>, only for an error\n * </div>\n * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role\n * (in particular not role=\"status\").\n */\nexport function SaveStatus({ save }: { save: SaveState }): ReactElement {\n  let text = \"\";\n  if (save.status === \"saving\") text = \"Saving...\";\n  else if (save.status === \"saved\") text = \"Saved\";\n\n  return (\n    <div className=\"save-line\">\n      <p aria-live=\"polite\">{text}</p>\n      {save.status === \"error\" && <p role=\"alert\">{save.message}</p>}\n    </div>\n  );\n}\n// FACTORY:END save-status"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"save-status","code":"/**\n * The line that stays at the bottom of the window:\n * <div className=\"save-line\">\n *   <p aria-live=\"polite\">  \"Saving...\" while saving, \"Saved\" when saved, else empty\n *   <p role=\"alert\">{message}</p>, only for an error\n * </div>\n * The aria-live paragraph is always rendered, so screen readers hear it change. It has no role\n * (in particular not role=\"status\").\n */\nexport function SaveStatus({ save }: { save: SaveState }): ReactElement {\n  let text = \"\";\n  if (save.status === \"saving\") text = \"Saving...\";\n  else if (save.status === \"saved\") text = \"Saved\";\n\n  return (\n    <div className=\"save-line\">\n      <p aria-live=\"polite\">{text}</p>\n      {save.status === \"error\" && <p role=\"alert\">{save.message}</p>}\n    </div>\n  );\n}"}
```

→

```
OK: wrote 21 lines between the save-status markers; all functions written
```

## Stopped: every marker written
