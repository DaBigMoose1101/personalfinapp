# implement web-email

target: packages/web/src/email.ts
markers: request-email, use-email

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the necessary files to understand the context:
1. The target file: `packages/web/src/email.ts`
2. The model file: `packages/web/src/banks.ts`
3. The shared types: `packages/shared/src/email.ts`
4. The test file: `packages/web/src/email.test.tsx`

Let me read these files to understand the structure and requirements.

### Tool read_file

```
{"path":"packages/web/src/email.ts"}
```

→

```
    1  // The Email section's requests and state. Nothing here is ever stored in the browser.
    2  import type { EmailProviderId, EmailState } from "@finapp/shared/email";
    3  import { useEffect, useRef, useState } from "react";
    4  import { NOT_RUNNING } from "./load.ts";
    5  
    6  /** The pause between checks while the app is checking the inboxes, and before a retry. */
    7  export const EMAIL_POLL_MS = 2000;
    8  
    9  export type EmailResult =
   10    | { status: "ok"; email: EmailState }
   11    | { status: "locked" }
   12    | { status: "error"; message: string };
   13  
   14  export type ConnectFields = { provider: EmailProviderId; address: string; password: string };
   15  
   16  export type EmailControls = {
   17    email: EmailState | null;
   18    problem: string | null;
   19    /** True while an action is on its way. */
   20    busy: boolean;
   21    /** Resolves true when the inbox was connected. */
   22    connect(fields: ConnectFields): Promise<boolean>;
   23    check(): void;
   24    remove(inboxId: string): void;
   25  };
   26  
   27  // FACTORY:BEGIN request-email
   28  /**
   29   * One email request. Without `body`: fetch(path, { signal, headers: { Authorization:
   30   * "Bearer <token>" } }). With `body` (a string): also method "POST" and "Content-Type":
   31   * "application/json". Status 200: { status: "ok", email: the reply's JSON }; 401: { status:
   32   * "locked" }; any other status: { status: "error", message: the reply's text }; fetch or reading
   33   * the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never rejects.
   34   */
   35  export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {
   36    throw new Error("not implemented");
   37  }
   38  // FACTORY:END request-email
   39  
   40  // FACTORY:BEGIN use-email
   41  /**
   42   * A React hook modeled on useBanks in banks.ts.
   43   * - On [token], and once more each time `revision` changes after the first render (not while an
   44   *   action is in flight): GET "/api/email".
   45   * - An "ok" reply sets email; while email.checking is true, GET again EMAIL_POLL_MS later
   46   *   (setTimeout, at most one timer pending), else no more requests.
   47   * - "locked": onLocked(), no more requests.
   48   * - A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the
   49   *   next good reply clears it.
   50   * - A failed action: problem is its message, then GET "/api/email" once; the message stays until
   51   *   the next action is sent.
   52   * - connect(fields) POSTs "/api/email/connect" with JSON.stringify(fields), check() POSTs
   53   *   "/api/email/check" with "{}", remove(inboxId) POSTs "/api/email/remove" with
   54   *   JSON.stringify({ inboxId }). Only one action at a time: while one is in flight the others do
   55   *   nothing (connect resolves false) and `busy` is true. connect resolves true only for "ok".
   56   * Ignore a reply older than one already applied (number the requests). After an await, do
   57   * nothing if the signal is aborted (connect then resolves false). Unmounting or a new token
   58   * clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref.
   59   * The password is only ever in the request body: never in state, a ref, storage or a log.
   60   */
   61  export function useEmail(token: string, onLocked: () => void, revision?: number): EmailControls {
   62    throw new Error("not implemented");
   63  }
   64  // FACTORY:END use-email
```

### Tool read_file

```
{"path":"packages/web/src/banks.ts"}
```

→

```
    1  // The Banks section's requests and state.
    2  import type { BankState } from "@finapp/shared/banks";
    3  import { useEffect, useRef, useState } from "react";
    4  import { NOT_RUNNING } from "./load.ts";
    5  
    6  /** The pause between checks while the app is working on the banks, and before a retry. */
    7  export const BANKS_POLL_MS = 2000;
    8  
    9  export type BankResult =
   10    | { status: "ok"; banks: BankState }
   11    | { status: "locked" }
   12    | { status: "error"; message: string };
   13  
   14  export type BankControls = {
   15    banks: BankState | null;
   16    problem: string | null;
   17    connect(): void;
   18    cancel(): void;
   19    sync(): void;
   20    signIn(bankId: string): void;
   21  };
   22  
   23  /**
   24   * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
   25   * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
   26   * and `body` as the body. Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
   27   * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
   28   * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
   29   * rejects.
   30   */
   31  export async function requestBanks(
   32    token: string,
   33    path: string,
   34    post: boolean,
   35    signal: AbortSignal,
   36    body: string = "{}",
   37  ): Promise<BankResult> {
   38    try {
   39      const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
   40      if (post) {
   41        init.method = "POST";
   42        init.headers = { ...init.headers, "Content-Type": "application/json" };
   43        init.body = body;
   44      }
   45      const response = await fetch(path, init);
   46      if (response.status === 200) {
   47        const banks: BankState = await response.json();
   48        return { status: "ok", banks };
   49      }
   50      if (response.status === 401) {
   51        return { status: "locked" };
   52      }
   53      const text = await response.text();
   54      return { status: "error", message: text };
   55    } catch {
   56      return { status: "error", message: NOT_RUNNING };
   57    }
   58  }
   59  
   60  /**
   61   * A React hook: calls onChange() once, in an effect, each time `revision` differs from the value of
   62   * the previous render. Never on the first render, and not on a re-render with the same value. Use a
   63   * ref holding the last seen revision (start it with the first render's value) and a useEffect on
   64   * [revision] that compares, stores and calls. The onChange of the current render is the one called.
   65   * An undefined revision that stays undefined never calls it.
   66   */
   67  function useRevisionReload(revision: number | undefined, onChange: () => void): void {
   68    const lastRevisionRef = useRef(revision);
   69  
   70    useEffect(() => {
   71      const last = lastRevisionRef.current;
   72      lastRevisionRef.current = revision;
   73  
   74      if (last === undefined) return;
   75      if (revision === undefined) return;
   76      if (revision === last) return;
   77  
   78      onChange();
   79    }, [revision, onChange]);
   80  }
   81  
   82  /**
   83   * A React hook modeled on useChat in chat.ts. signIn(bankId) POSTs "/api/banks/sign-in" with
   84   * { bankId }, guarded like connect. When `revision` (from the overview) changes after the first
   85   * render, GET "/api/banks" once, unless an action's POST is in flight. In an effect on [token] it
   86   * loads GET "/api/banks" once with requestBanks. Then:
   87   * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
   88   *   later (setTimeout, never setInterval); if "idle", no more requests;
   89   * - "locked": onLocked(), and no more req
```

### Tool read_file

```
{"path":"packages/shared/src/email.ts"}
```

→

```
    1  // The read-only email inboxes: what the dashboard and the server share. No zod.
    2  
    3  /** The providers an inbox can be connected to, in the order they are shown. */
    4  export const EMAIL_PROVIDERS = [
    5    { id: "gmail", label: "Gmail" },
    6    { id: "icloud", label: "iCloud" },
    7    { id: "yahoo", label: "Yahoo" },
    8    { id: "fastmail", label: "Fastmail" },
    9  ] as const;
   10  
   11  export type EmailProviderId = (typeof EMAIL_PROVIDERS)[number]["id"];
   12  export type InboxStatus = "unchecked" | "ok" | "refused" | "unreachable";
   13  
   14  export type EmailInbox = {
   15    id: string;
   16    /** The provider's label, then " 2", " 3" for later inboxes of the same provider. */
   17    name: string;
   18    provider: EmailProviderId;
   19    address: string;
   20    status: InboxStatus;
   21    checkedAt: string | null;
   22  };
   23  
   24  export type EmailState = { sample: boolean; checking: boolean; setup: string | null; inboxes: EmailInbox[] };
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand the expected behavior:

### Tool read_file

```
{"path":"packages/web/src/email.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC14: the Email section.
    3  import type { EmailInbox, EmailState } from "@finapp/shared/email";
    4  import type { Overview } from "@finapp/shared/overview";
    5  import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { EMAIL_POLL_MS, requestEmail, useEmail } from "./email.ts";
    9  import { ConnectForm, EmailSection, InboxRow } from "./EmailSection.tsx";
   10  import { formatDateTime } from "./format.ts";
   11  import { NOT_RUNNING } from "./load.ts";
   12  
   13  const TOKEN = "ab".repeat(32);
   14  const NOTE = "Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.";
   15  const PROVIDERS_NOTE = "What it reads is sent to Anthropic (Claude) or Google (Gemini).";
   16  const inbox = (more: Partial<EmailInbox> = {}): EmailInbox =>
   17    ({ id: "i1", name: "Gmail", provider: "gmail", address: "r@example.com", status: "ok", checkedAt: "2026-03-01T12:00:00.000Z", ...more });
   18  const state = (more: Partial<EmailState> = {}): EmailState => ({ sample: false, checking: false, setup: null, inboxes: [], ...more });
   19  const json = (value: unknown) => new Response(JSON.stringify(value));
   20  const text = (body: string, status: number) => new Response(body, { status });
   21  
   22  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   23  let replies: Record<string, () => Response | Promise<Response>>;
   24  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);
   25  
   26  beforeEach(() => {
   27    vi.useFakeTimers();
   28    fetchMock.mockReset();
   29    replies = { "/api/email": () => json(state()) };
   30    fetchMock.mockImplementation(async (url) => {
   31      const reply = replies[url];
   32      if (!reply) throw new TypeError("no route");
   33      return reply();
   34    });
   35    vi.stubGlobal("fetch", fetchMock);
   36  });
   37  afterEach(() => {
   38    cleanup();
   39    vi.unstubAllGlobals();
   40    vi.useRealTimers();
   41  });
   42  
   43  const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
   44  async function open(onLocked = () => {}) {
   45    const view = render(<EmailSection token={TOKEN} onLocked={onLocked} />);
   46    await pass();
   47    return view;
   48  }
   49  const button = (name: string) => screen.getByRole("button", { name });
   50  const click = async (name: string) => { fireEvent.click(button(name)); await pass(); };
   51  const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);
   52  const address = () => screen.getByLabelText("Email address") as HTMLInputElement;
   53  const password = () => screen.getByLabelText("App password") as HTMLInputElement;
   54  const fill = (a: string, p: string) => {
   55    fireEvent.change(address(), { target: { value: a } });
   56    fireEvent.change(password(), { target: { value: p } });
   57  };
   58  
   59  describe("requestEmail", () => {
   60    const signal = new AbortController().signal;
   61    it("GETs, and POSTs a body", async () => {
   62      await expect(requestEmail(TOKEN, "/api/email", signal)).resolves.toEqual({ status: "ok", email: state() });
   63      replies["/api/email/check"] = () => json(state());
   64      await requestEmail(TOKEN, "/api/email/check", signal, "{}");
   65      expect(calls("/api/email")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
   66      expect(calls("/api/email")[0]![1].method ?? "GET").toBe("GET");
   67      expect(calls("/api/email/check")[0]![1]).toMatchObject({ method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
   68    });
   69    it("names 401, other errors an
```

## Turn 3 (tool_calls)

### Thinking

Now I have a comprehensive understanding of the codebase. Let me also check the `load.ts` file to see what `NOT_RUNNING` is:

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

## Turn 4 (tool_calls)

### Thinking

Now I have a clear understanding of the codebase. Let me implement both functions:

1. `requestEmail` - similar to `requestBanks` but simpler (no `post` boolean, uses `body` parameter directly)
2. `useEmail` - similar to `useBanks` but with some differences:
   - Uses `EmailState` instead of `BankState`
   - The polling condition is `email.checking` instead of `banks.status !== "idle"`
   - Actions are `connect(fields)`, `check()`, `remove(inboxId)` instead of `connect()`, `cancel()`, `sync()`, `signIn(bankId)`
   - `connect` takes `ConnectFields` and resolves `Promise<boolean>` (true for "ok", false otherwise)
   - `check()` and `remove()` are void
   - The problem handling is different: a single `problem` state (not separated into actionProblem and loadProblem)
   - "A failed action: problem is its message, then GET "/api/email" once; the message stays until the next action is sent"
   - "A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the next good reply clears it"

Let me carefully implement these based on the doc comments and tests.

For `requestEmail`:
- Without body: GET with Authorization header and signal
- With body: POST with Authorization header, Content-Type: application/json, and body
- Status 200: { status: "ok", email: response.json() }
- Status 401: { status: "locked" }
- Other status: { status: "error", message: response.text() }
- Fetch or reading failure: { status: "error", message: NOT_RUNNING }
- Never rejects

For `useEmail`:
- On `[token]`: GET "/api/email"
- Each time `revision` changes after first render: GET "/api/email" (but not while an action is in flight)
- "ok" reply: sets email; while email.checking is true, GET again EMAIL_POLL_MS later (setTimeout, at most one timer pending)
- "locked": onLocked(), no more requests
- Failed GET: problem is its message, GET again EMAIL_POLL_MS later (email is kept); next good reply clears it
- Failed action: problem is its message, then GET "/api/email" once; message stays until next action is sent
- connect(fields): POST "/api/email/connect" with JSON.stringify(fields), resolves true only for "ok"
- check(): POST "/api/email/check" with "{}"
- remove(inboxId): POST "/api/email/remove" with JSON.stringify({ inboxId })
- Only one action at a time: while one is in flight, others do nothing (connect resolves false) and busy is true
- Ignore replies older than one already applied (number requests)
- After await, do nothing if signal is aborted
- Unmounting or new token: clear timer, abort all requests with one AbortController
- Keep onLocked in a ref
- Password only in request body

Let me look at the test more carefully to understand the expected behavior:

Test "runs one action at a time and keeps its error":
1. connect(fields) starts
2. busy is true
3. Second connect, check, and remove are called while first is in flight
4. second resolves false
5. Only one POST was made
6. First connect body matches fields
7. When first finishes with 502, first resolves false
8. After pass(), problem is "refused", busy is false
9. /api/email called once more (the reload after failed action)

Test "sends check and remove":
1. check() POSTs "/api/email/check" with "{}"
2. remove("i9") POSTs "/api/email/remove" with '{"inboxId":"i9"}'

Now let me implement:

```typescript
export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {
  try {
    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
    if (body !== undefined) {
      init.method = "POST";
      init.headers = { ...init.headers, "Content-Type": "application/json" };
      init.body = body;
    }
    const response = await fetch(path, init);
    if (response.status === 200) {
      const email: EmailState = await response.json();
      return { status: "ok", email };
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

For `useEmail`, I need to be more careful. Looking at the doc comment and tests:

- "On [token], and once more each time `revision` changes after the first render (not while an action is in flight): GET "/api/email"."
- So revision changes trigger a reload only if no action is in flight.

- "An "ok" reply sets email; while email.checking is true, GET again EMAIL_POLL_MS later (setTimeout, at most one timer pending), else no more requests."
- So after an "ok" with checking=true, we schedule another GET.

- "locked": onLocked(), no more requests.
- "A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the next good reply clears it."
- So a failed GET sets problem and schedules a retry.

- "A failed action: problem is its message, then GET "/api/email" once; the message stays until the next action is sent."
- So a failed action sets problem and does one GET. The message stays until the next action is sent (not until the next good reply).

Wait, let me re-read: "the message stays until the next action is sent". So when a new action is sent, the problem is cleared. This is different from the banks pattern where actionProblem is cleared when an action is sent.

Looking at banks.ts:
```typescript
async function send(path: string, body?: string): Promise<void> {
  setActionProblem(null);  // Clears the action problem when an action is sent
  ...
}
```

So for email, the same pattern should apply: when an action is sent, the problem is cleared.

But wait, the test says:
```
await act(async () => { finish(text("refused", 502)); await first; });
await expect(first).resolves.toBe(false);
await pass();
expect(view.result.current).toMatchObject({ problem: "refused", busy: false });
```

So after a failed action, the problem stays. And the doc says "the message stays until the next action is sent". So the next action sent will clear it.

Let me also check: "connect resolves true only for 'ok'". So connect returns true if the result is "ok", false otherwise.

Now for the implementation:

```typescript
export function useEmail(token: string, onLocked: () => void, revision?: number): EmailControls {
  const [email, setEmail] = useState<EmailState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onLockedRef = useRef(onLocked);
  onLockedRef.current = onLocked;

  const abortControllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNumberRef = useRef(0);
  const appliedRequestNumberRef = useRef(-1);
  const actionInFlightRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const apply = (result: EmailResult, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) return;
    clearTimer();
    appliedRequestNumberRef.current = requestNumber;

    if (result.status === "locked") {
      onLockedRef.current();
      return;
    }

    if (result.status === "ok") {
      setEmail(result.email);
      setProblem(null);
      if (result.email.checking) {
        timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);
      }
    } else if (result.status === "error") {
      setProblem(result.message);
      timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);
    }
  };

  const loadEmail = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestEmail(token, "/api/email", signal).then((result) => {
      if (signal.aborted) return;
      apply(result, requestNumber);
    });
  };

  async function sendAction

### Tool write_function

```
{"marker":"request-email","code":"export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {\n  try {\n    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };\n    if (body !== undefined) {\n      init.method = \"POST\";\n      init.headers = { ...init.headers, \"Content-Type\": \"application/json\" };\n      init.body = body;\n    }\n    const response = await fetch(path, init);\n    if (response.status === 200) {\n      const email: EmailState = await response.json();\n      return { status: \"ok\", email };\n    }\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 29 lines between the request-email markers; still to write: use-email
```

## Turn 5 (tool_calls)

### Thinking

Now let me write the `useEmail` function. I need to be very careful about the implementation details:

1. On `[token]`: GET "/api/email"
2. Each time `revision` changes after first render: GET "/api/email" (but not while an action is in flight)
3. "ok" reply: sets email; while email.checking is true, GET again EMAIL_POLL_MS later
4. "locked": onLocked(), no more requests
5. Failed GET: problem is its message, GET again EMAIL_POLL_MS later; next good reply clears it
6. Failed action: problem is its message, then GET "/api/email" once; message stays until next action is sent
7. connect(fields): POST "/api/email/connect" with JSON.stringify(fields), resolves true only for "ok"
8. check(): POST "/api/email/check" with "{}"
9. remove(inboxId): POST "/api/email/remove" with JSON.stringify({ inboxId })
10. Only one action at a time: while one is in flight, others do nothing (connect resolves false) and busy is true
11. Ignore replies older than one already applied
12. After await, do nothing if signal is aborted
13. Unmounting or new token: clear timer, abort all requests
14. Keep onLocked in a ref
15. Password only in request body

Looking at the test again for the revision behavior:
```
it("loads again when the revision changes", async () => {
  const view = await hook();
  view.rerender({ revision: 1 });
  await pass();
  expect(calls("/api/email")).toHaveLength(1);
  view.rerender({ revision: 2 });
  await pass();
  expect(calls("/api/email")).toHaveLength(2);
});
```

So rerendering with the same revision (1 -> 1) doesn't trigger a new request. Only 1 -> 2 does.

Looking at the `useRevisionReload` in banks.ts:
```typescript
function useRevisionReload(revision: number | undefined, onChange: () => void): void {
  const lastRevisionRef = useRef(revision);

  useEffect(() => {
    const last = lastRevisionRef.current;
    lastRevisionRef.current = revision;

    if (last === undefined) return;
    if (revision === undefined) return;
    if (revision === last) return;

    onChange();
  }, [revision, onChange]);
}
```

So it uses a useEffect on [revision] to detect changes. I need to do the same for email.

Now let me implement `useEmail`:

### Tool write_function

```
{"marker":"use-email","code":"export function useEmail(token: string, onLocked: () => void, revision?: number): EmailControls {\n  const [email, setEmail] = useState<EmailState | null>(null);\n  const [problem, setProblem] = useState<string | null>(null);\n  const [busy, setBusy] = useState(false);\n\n  const onLockedRef = useRef(onLocked);\n  onLockedRef.current = onLocked;\n\n  const abortControllerRef = useRef<AbortController | null>(null);\n  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);\n  const requestNumberRef = useRef(0);\n  const appliedRequestNumberRef = useRef(-1);\n  const actionInFlightRef = useRef(false);\n\n  const clearTimer = () => {\n    if (timerRef.current) {\n      clearTimeout(timerRef.current);\n      timerRef.current = null;\n    }\n  };\n\n  const apply = (result: EmailResult, requestNumber: number) => {\n    if (requestNumber <= appliedRequestNumberRef.current) return;\n    clearTimer();\n    appliedRequestNumberRef.current = requestNumber;\n\n    if (result.status === \"locked\") {\n      onLockedRef.current();\n      return;\n    }\n\n    if (result.status === \"ok\") {\n      setEmail(result.email);\n      setProblem(null);\n      if (result.email.checking) {\n        timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);\n      }\n    } else if (result.status === \"error\") {\n      setProblem(result.message);\n      timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);\n    }\n  };\n\n  const loadEmail = () => {\n    clearTimer();\n    const requestNumber = ++requestNumberRef.current;\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) return;\n\n    requestEmail(token, \"/api/email\", signal).then((result) => {\n      if (signal.aborted) return;\n      apply(result, requestNumber);\n    });\n  };\n\n  async function sendAction(path: string, body?: string): Promise<boolean> {\n    setBusy(true);\n    setProblem(null);\n    const requestNumber = ++requestNumberRef.current;\n    clearTimer();\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) {\n      setBusy(false);\n      return false;\n    }\n\n    actionInFlightRef.current = true;\n    const result = await requestEmail(token, path, signal, body);\n    actionInFlightRef.current = false;\n    setBusy(false);\n    if (signal.aborted) return false;\n    apply(result, requestNumber);\n    return result.status === \"ok\";\n  }\n\n  const connect = async (fields: ConnectFields): Promise<boolean> => {\n    if (actionInFlightRef.current) return false;\n    return sendAction(\"/api/email/connect\", JSON.stringify(fields));\n  };\n\n  const check = async () => {\n    if (actionInFlightRef.current) return;\n    await sendAction(\"/api/email/check\", \"{}\");\n  };\n\n  const remove = async (inboxId: string) => {\n    if (actionInFlightRef.current) return;\n    await sendAction(\"/api/email/remove\", JSON.stringify({ inboxId }));\n  };\n\n  const reloadUnlessPosting = () => {\n    if (actionInFlightRef.current) return;\n    loadEmail();\n  };\n\n  const lastRevisionRef = useRef(revision);\n\n  useEffect(() => {\n    const last = lastRevisionRef.current;\n    lastRevisionRef.current = revision;\n\n    if (last === undefined) return;\n    if (revision === undefined) return;\n    if (revision === last) return;\n\n    reloadUnlessPosting();\n  }, [revision]);\n\n  useEffect(() => {\n    if (!token) {\n      clearTimer();\n      if (abortControllerRef.current) abortControllerRef.current.abort();\n      abortControllerRef.current = null;\n      return;\n    }\n\n    const abortController = new AbortController();\n    abortControllerRef.current = abortController;\n    appliedRequestNumberRef.current = -1;\n    actionInFlightRef.current = false;\n    setProblem(null);\n\n    loadEmail();\n\n    return () => {\n      clearTimer();\n      abortController.abort();\n    };\n  }, [token]);\n\n  return { email, problem, busy, connect, check, remove };\n}"}
```

→

```
OK: wrote 152 lines between the use-email markers; all functions written
```

## Stopped: every marker written
