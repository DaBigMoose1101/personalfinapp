# implement load

target: packages/web/src/load.ts
markers: load-pdf-lines

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code structure, imports, types, and the `postChange` function that shows the pattern.

### Tool read_file

```
{"path":"packages/web/src/load.ts"}
```

→

```
    1  // Fetching the dashboard's data.
    2  import type { ExportDataSet, ExportFormat } from "@finapp/shared/export";
    3  import type { Overview } from "@finapp/shared/overview";
    4  
    5  export type LoadState =
    6    /** No token, or the server refused it. */
    7    | { status: "locked" }
    8    | { status: "loading" }
    9    | { status: "error"; message: string }
   10    | { status: "loaded"; overview: Overview };
   11  
   12  export const NOT_RUNNING = "The app isn't running. Start it with npm start.";
   13  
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
   24    try {
   25      const response = await fetch("/api/overview", {
   26        headers: { Authorization: `Bearer ${token}` },
   27        signal,
   28      });
   29  
   30      if (response.status === 200) {
   31        const overview: Overview = await response.json();
   32        return { status: "loaded", overview };
   33      }
   34  
   35      if (response.status === 401) {
   36        return { status: "locked" };
   37      }
   38  
   39      const text = await response.text();
   40      return { status: "error", message: text };
   41    } catch {
   42      return { status: "error", message: NOT_RUNNING };
   43    }
   44  }
   45  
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
   76  
   77  /**
   78   * Requests "/api/revision" once with fetch, passing `signal` and the header
   79   * Authorization: "Bearer <token>". Status 200: the `revision` of the reply's JSON (null if it is
   80   * not a number). Status 401: "locked". Any other status, or fetch or reading the reply failing
   81   * (also when aborted): null. Never rejects.
   82   */
   83  export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
   84    try {
   85      const response = await fetch("/api/revision", {
   86        headers: { Authorization: `Bearer ${token}` },
   87        signal,
   88      });
   89  
   90      if (response.status === 200) {
   91        const data = await response.json();
   92        if (typeof data.rev
```

### Tool read_file

```
{"path":"packages/web/src/import.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 017, AC10: the Import section.
    3  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    4  import type { Account } from "@finapp/shared/schemas";
    5  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { withIdleChat } from "./chat-stub.ts";
    9  import {
   10    accountChoice, balanceCents, columnNames, isPdfFile, mappingComplete, previewRows, saveRequest, skippedText, summaryText,
   11    type AccountDraft,
   12  } from "./import-form.ts";
   13  import { loadPdfLines, NOT_RUNNING } from "./load.ts";
   14  
   15  const TOKEN = "ab".repeat(32);
   16  const OLD = "22222222-2222-4222-8222-222222222222";
   17  const imported: Account = { id: "import-account-x", name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100, creditLimitCents: null };
   18  const sample: Account = { id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null };
   19  const tx = (id: string, accountId: string, date: string, amountCents: number): OverviewTransaction => ({
   20    id, accountId, date, amountCents, description: "OLD", merchant: "Old", pending: false, pendingTransactionId: null, category: null,
   21  });
   22  
   23  const EMPTY: Overview = {
   24    dataSet: "sample", exportsDir: "/data/sample/exports", revision: 1, charts: [], accounts: [], transactions: [], categories: [],
   25    cashFlow: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
   26    forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null },
   27    metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] },
   28    debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
   29  };
   30  const WITH_IMPORT: Overview = {
   31    ...EMPTY, accounts: [sample, imported], transactions: [tx(`import-${OLD}-0`, imported.id, "2026-01-05", -500)],
   32  };
   33  
   34  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   35  const json = (value: unknown) => new Response(JSON.stringify(value));
   36  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   37  const sent = () => JSON.parse(posts().at(-1)![1].body as string);
   38  
   39  beforeEach(() => {
   40    vi.useFakeTimers({ toFake: ["Date"] });
   41    vi.setSystemTime(new Date(2026, 2, 15, 12));
   42    fetchMock.mockReset();
   43    vi.stubGlobal("fetch", withIdleChat(fetchMock));
   44  });
   45  afterEach(() => {
   46    cleanup();
   47    vi.unstubAllGlobals();
   48    vi.useRealTimers();
   49  });
   50  
   51  const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0)); });
   52  type Reply = (url: string, init: RequestInit) => Promise<Response>;
   53  async function open(overview: Overview = EMPTY, reply: Reply = async () => json(overview)) {
   54    fetchMock.mockImplementation(async (url, init) => (init.method === "POST" ? reply(url, init) : json(overview)));
   55    const view = render(<App token={TOKEN} />);
   56    await screen.findByRole("heading", { level: 2, name: "Import" });
   57    return view;
   58  }
   59  const section = () => screen.getByRole("region", { name: "Import" });
   60  const q = () => within(section());
   61  const select = (name: string) => q().getByRole("combobox", { name }) as HTMLSelectElement;
   62  const box = (label: string) => q().getByLabelText(label) as HTMLInputElement;
   63  const type = (label: string, value: string) 
```

## Turn 2 (tool_calls)

### Thinking

Now I have the full context. Let me analyze what I need to do:

1. The `loadPdfLines` function needs to POST the file (Blob) to `/api/import/pdf` with:
   - Headers: `Authorization: "Bearer <token>"` and `Content-Type: "application/pdf"`
   - Body: the file itself (the Blob)

2. Response handling:
   - Status 200: `{ status: "loaded", lines: the reply's JSON .lines }`
   - Status 401: `{ status: "locked" }`
   - Any other status: `{ status: "error", message: the reply's text }`
   - Fetch or reading the reply failing: `{ status: "error", message: NOT_RUNNING }`
   - Never rejects

3. Looking at the test:
   - `expect(init.body).toBe(file);` - the body should be the file Blob directly
   - `expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/pdf" });`
   - Success: `json({ lines: ["a"] })` → `{ status: "loaded", lines: ["a"] }`
   - 401: `{ status: "locked" }`
   - 400: `{ status: "error", message: "Nope." }`
   - Error/throw: `{ status: "error", message: NOT_RUNNING }`

4. Looking at `postChange` for the pattern, I need to:
   - Use try/catch
   - Handle 200, 401, and other statuses
   - Catch block returns NOT_RUNNING

5. For the 200 response, I need to extract `.lines` from the JSON. Looking at `PdfResult`:
   ```ts
   export type PdfResult =
     | { status: "loaded"; lines: string[] }
     | { status: "locked" }
     | { status: "error"; message: string };
   ```

So I need to get the JSON and extract the `lines` property. Let me write the function:

```ts
export async function loadPdfLines(token: string, file: Blob): Promise<PdfResult> {
  try {
    const response = await fetch("/api/import/pdf", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/pdf" },
      body: file,
    });

    if (response.status === 200) {
      const data = await response.json();
      return { status: "loaded", lines: data.lines };
    }

    if (response.status === 401) {
      return { status: "locked" };
    }

    const text = await response.text();
    return { status: "error", message: text };
  } catch {
    return { status: "error", message: NOT_RUNNING };
  }
}
```

Wait, I need to be careful about the type. `data.lines` could be typed as `unknown` since `response.json()` returns `any`. But in strict TypeScript with `noUncheckedIndexedAccess`, I need to handle this properly.

Let me check: `response.json()` returns `Promise<unknown>` in strict mode. So `data` would be `unknown`, and `data.lines` would need proper typing. But looking at how other functions handle this, they use a type assertion like `const overview: Overview = await response.json();`.

For `lines`, I need it to be `string[]`. I can use a type assertion:
```ts
const data = await response.json() as { lines: string[] };
return { status: "loaded", lines: data.lines };
```

Or I could use:
```ts
const json = await response.json();
return { status: "loaded", lines: json.lines as string[] };
```

Looking at the existing code patterns in the file, they use direct type annotations on the variable. Let me follow that pattern.

Actually, looking more carefully at the existing code:
```ts
const overview: Overview = await response.json();
```

This works because `Overview` is imported and defined. For `lines`, I need `string[]`. Let me just do:

```ts
const data = await response.json() as { lines: string[] };
return { status: "loaded", lines: data.lines };
```

This is clean and type-safe. The `as { lines: string[] }` assertion is necessary because `response.json()` returns `Promise<unknown>` in strict mode.

Wait, actually let me reconsider. The test expects `lines` to be `string[]`. The API returns `{ lines: ["a"] }`. So the type assertion makes sense.

Let me finalize the implementation.

### Tool write_function

```
{"marker":"load-pdf-lines","code":"// FACTORY:BEGIN load-pdf-lines\n/**\n * POSTs the file itself as the body of \"/api/import/pdf\" once with fetch, with the headers\n * Authorization: \"Bearer <token>\" and \"Content-Type\": \"application/pdf\". Like postChange: status\n * 200: { status: \"loaded\", lines: the reply's JSON .lines }; 401: { status: \"locked\" }; any other\n * status: { status: \"error\", message: the reply's text }; fetch or reading the reply failing:\n * { status: \"error\", message: NOT_RUNNING }. Never rejects.\n */\nexport async function loadPdfLines(token: string, file: Blob): Promise<PdfResult> {\n  try {\n    const response = await fetch(\"/api/import/pdf\", {\n      method: \"POST\",\n      headers: { Authorization: `Bearer ${token}`, \"Content-Type\": \"application/pdf\" },\n      body: file,\n    });\n\n    if (response.status === 200) {\n      const data = await response.json() as { lines: string[] };\n      return { status: \"loaded\", lines: data.lines };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}\n// FACTORY:END load-pdf-lines"}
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
{"marker":"load-pdf-lines","code":"/**\n * POSTs the file itself as the body of \"/api/import/pdf\" once with fetch, with the headers\n * Authorization: \"Bearer <token>\" and \"Content-Type\": \"application/pdf\". Like postChange: status\n * 200: { status: \"loaded\", lines: the reply's JSON .lines }; 401: { status: \"locked\" }; any other\n * status: { status: \"error\", message: the reply's text }; fetch or reading the reply failing:\n * { status: \"error\", message: NOT_RUNNING }. Never rejects.\n */\nexport async function loadPdfLines(token: string, file: Blob): Promise<PdfResult> {\n  try {\n    const response = await fetch(\"/api/import/pdf\", {\n      method: \"POST\",\n      headers: { Authorization: `Bearer ${token}`, \"Content-Type\": \"application/pdf\" },\n      body: file,\n    });\n\n    if (response.status === 200) {\n      const data = await response.json() as { lines: string[] };\n      return { status: \"loaded\", lines: data.lines };\n    }\n\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 30 lines between the load-pdf-lines markers; all functions written
```

## Stopped: every marker written
