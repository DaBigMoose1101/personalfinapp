# implement web-banks

target: packages/web/src/banks.ts
markers: request-banks, use-banks

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the relevant files to understand the context and requirements.

I need to:
1. Read the target file `packages/web/src/banks.ts` to see the existing stubs and imports
2. Read `packages/web/src/chat.ts` to understand the pattern from `requestChat` and `useChat`
3. Read `packages/shared/src/banks.ts` to understand `BankState`, `BankResult`, and `BankControls`
4. Read the test file to understand what needs to pass

Let me start by reading these files.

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
   20  };
   21  
   22  // FACTORY:BEGIN request-banks
   23  /**
   24   * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
   25   * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
   26   * and body "{}". Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
   27   * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
   28   * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
   29   * rejects.
   30   */
   31  export async function requestBanks(token: string, path: string, post: boolean, signal: AbortSignal): Promise<BankResult> {
   32    throw new Error("not implemented");
   33  }
   34  // FACTORY:END request-banks
   35  
   36  // FACTORY:BEGIN use-banks
   37  /**
   38   * A React hook modeled on useChat in chat.ts. In an effect on [token] it loads GET "/api/banks" once
   39   * with requestBanks. Then:
   40   * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
   41   *   later (setTimeout, never setInterval); if "idle", no more requests;
   42   * - "locked": onLocked(), and no more requests;
   43   * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
   44   *   successful reply clears that message;
   45   * - a failed POST (connect, cancel, sync): show its message, and GET "/api/banks" once at once to
   46   *   learn the current state; that message stays until the user's next action is sent (a successful
   47   *   GET does not clear it).
   48   * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
   49   * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
   50   * clears the action message when it is sent. While one action is in flight, further connect or sync
   51   * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
   52   * ignore a reply older than one already applied. At most one timer is pending: starting a request
   53   * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new
   54   * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref
   55   * so a new callback restarts nothing. Call every function through refs or define it so that timers
   56   * never use stale state.
   57   */
   58  export function useBanks(token: string, onLocked: () => void): BankControls {
   59    throw new Error("not implemented");
   60  }
   61  // FACTORY:END use-banks
```

### Tool read_file

```
{"path":"packages/web/src/chat.ts"}
```

→

```
    1  // The dashboard chat's requests and state.
    2  import type { ChatState } from "@finapp/shared/chat";
    3  import { useEffect, useRef, useState } from "react";
    4  import { NOT_RUNNING } from "./load.ts";
    5  
    6  /** The pause after a reply before the next check, while Claude is working. */
    7  export const CHAT_POLL_MS = 500;
    8  /** The pause before trying again after a failed request. */
    9  export const CHAT_RETRY_MS = 2000;
   10  
   11  export type ChatResult =
   12    | { status: "ok"; chat: ChatState }
   13    | { status: "locked" }
   14    | { status: "error"; message: string };
   15  
   16  export type ChatControls = {
   17    chat: ChatState | null;
   18    problem: string | null;
   19    send(text: string): Promise<boolean>;
   20    stop(): void;
   21    reset(): void;
   22  };
   23  
   24  /**
   25   * One chat request. With `body` undefined: a GET of `path` with the header Authorization:
   26   * "Bearer <token>". Otherwise a POST with also "Content-Type": "application/json" and
   27   * JSON.stringify(body). Both pass `signal`. Resolves to: status 200: { status: "ok", chat: the
   28   * reply's JSON }; 401: { status: "locked" }; any other status: { status: "error", message: the
   29   * reply's text }; fetch or reading the reply failing (also when aborted): { status: "error",
   30   * message: NOT_RUNNING }. Never rejects.
   31   */
   32  export async function requestChat(token: string, path: string, body: unknown, signal: AbortSignal): Promise<ChatResult> {
   33    try {
   34      const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
   35      if (body !== undefined) {
   36        init.method = "POST";
   37        init.headers = { ...init.headers, "Content-Type": "application/json" };
   38        init.body = JSON.stringify(body);
   39      }
   40      const response = await fetch(path, init);
   41      if (response.status === 200) {
   42        const chat: ChatState = await response.json();
   43        return { status: "ok", chat };
   44      }
   45      if (response.status === 401) {
   46        return { status: "locked" };
   47      }
   48      const text = await response.text();
   49      return { status: "error", message: text };
   50    } catch {
   51      return { status: "error", message: NOT_RUNNING };
   52    }
   53  }
   54  
   55  /**
   56   * A React hook for the conversation. With a null token it makes no request and send resolves
   57   * false. Otherwise, in an effect on [token], it loads GET "/api/chat" once. After each reply that
   58   * is applied:
   59   * - "ok": chat = result.chat, problem = null; if chat.status is "working", GET "/api/chat" again
   60   *   CHAT_POLL_MS later (setTimeout, never setInterval); if "idle", no more requests;
   61   * - "error": problem = result.message (chat is kept), GET "/api/chat" again CHAT_RETRY_MS later;
   62   * - "locked": onLocked(), and no more requests.
   63   * At most one timer is pending: starting any request clears it, and so does applying a reply
   64   * (before it schedules its own). Every request, POSTs included, gets its number from a counter
   65   * BEFORE it is sent (before the await); a reply whose number is lower than that of an applied
   66   * reply is ignored completely, so an older reply never replaces a newer one. A failed send, stop
   67   * or reset is an "error" reply like any other: problem is set and the GET retry is scheduled.
   68   * After every await, if that request's signal is aborted, nothing at all is done (no state, no
   69   * timer, no onLocked): an aborted fetch looks like a failure and must not start a retry.
   70   * send(text): POST "/api/chat/send" with { text }; resolves true if that reply was "ok", else
   71   * false (also after unmounting). While one send is in flight, another resolves false without a
   72   * request. stop(): POST "/api/chat/stop" with {}. reset(): POST "/api/chat/new
```

### Tool read_file

```
{"path":"packages/shared/src/banks.ts"}
```

→

```
    1  // What the bank routes reply with. Types only, with no imports.
    2  
    3  /** One bank the user connected. */
    4  export type ConnectedBank = {
    5    id: string;
    6    name: string;
    7    /** ISO date-time of the last successful sync, or null. */
    8    syncedAt: string | null;
    9    /** Accounts of a kind the app doesn't support. */
   10    skippedAccounts: number;
   11    error: string | null;
   12  };
   13  
   14  export type BankState = {
   15    status: "idle" | "connecting" | "syncing";
   16    /** What the user must fix before banks can be used, or null. */
   17    setup: string | null;
   18    /** The Plaid Hosted Link page, only while connecting. */
   19    linkUrl: string | null;
   20    banks: ConnectedBank[];
   21    error: string | null;
   22  };
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the test file to understand what needs to pass:

### Tool read_file

```
{"path":"packages/web/src/banks.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC12: the Banks section.
    3  import type { BankState } from "@finapp/shared/banks";
    4  import type { Overview } from "@finapp/shared/overview";
    5  import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { BANKS_POLL_MS, requestBanks, useBanks } from "./banks.ts";
    9  import { BankRow, BanksSection } from "./BanksSection.tsx";
   10  import { NOT_RUNNING } from "./load.ts";
   11  
   12  const TOKEN = "ab".repeat(32);
   13  const bank = { id: "1", name: "Platypus", syncedAt: "2026-03-01T12:00:00.000Z", skippedAccounts: 0, error: null };
   14  const state = (fields: Partial<BankState> = {}): BankState => ({ status: "idle", setup: null, linkUrl: null, banks: [], error: null, ...fields });
   15  const linking = state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" });
   16  const json = (value: unknown) => new Response(JSON.stringify(value));
   17  const text = (body: string, status: number) => new Response(body, { status });
   18  
   19  const EMPTY: Overview = {
   20    revision: 1, dataSet: "sandbox", accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], charts: [],
   21  };
   22  const FULL: Overview = {
   23    ...EMPTY, revision: 2,
   24    accounts: [{ id: "a", name: "Everyday", institution: "Platypus", type: "checking", balanceCents: 1, creditLimitCents: null }],
   25  };
   26  
   27  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   28  let replies: Record<string, () => Response | Promise<Response>>;
   29  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);
   30  
   31  beforeEach(() => {
   32    vi.useFakeTimers();
   33    fetchMock.mockReset();
   34    replies = { "/api/banks": () => json(state()), "/api/chat": () => json({ status: "idle", messages: [], error: null }) };
   35    fetchMock.mockImplementation(async (url) => {
   36      const reply = replies[url];
   37      if (!reply) throw new TypeError("no route");
   38      return reply();
   39    });
   40    vi.stubGlobal("fetch", fetchMock);
   41  });
   42  afterEach(() => {
   43    cleanup();
   44    vi.unstubAllGlobals();
   45    vi.useRealTimers();
   46  });
   47  
   48  const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
   49  async function open(onLocked = () => {}) {
   50    const view = render(<BanksSection token={TOKEN} onLocked={onLocked} />);
   51    await pass();
   52    return view;
   53  }
   54  const button = (name: string) => screen.getByRole("button", { name });
   55  const click = async (name: string) => {
   56    fireEvent.click(button(name));
   57    await pass();
   58  };
   59  const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);
   60  
   61  describe("requestBanks", () => {
   62    const signal = new AbortController().signal;
   63  
   64    it("GETs with the token, and POSTs an empty object", async () => {
   65      replies["/api/banks/sync"] = () => json(state());
   66      await expect(requestBanks(TOKEN, "/api/banks", false, signal)).resolves.toEqual({ status: "ok", banks: state() });
   67      await requestBanks(TOKEN, "/api/banks/sync", true, signal);
   68      expect(calls("/api/banks")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
   69      expect(calls("/api/banks")[0]![1].method ?? "GET").toBe("GET");
   70      expect(calls("/api/banks/sync")[0]![1]).toMatchObject({
   71        method: "POST", body: "{}", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
   72      });
   73    });
   74  
   75    it("names 401, other errors and no server", async () => {
   76      replies["/api/banks"]
```

## Turn 3 (tool_calls)

### Thinking

Now I need to read the BanksSection.tsx file to understand how it uses the useBanks hook:

### Tool read_file

```
{"path":"packages/web/src/BanksSection.tsx"}
```

→

```
    1  // The "Banks" section: connecting a Plaid sandbox bank and syncing.
    2  import type { ConnectedBank } from "@finapp/shared/banks";
    3  import { useRef, type ReactElement } from "react";
    4  import { useBanks } from "./banks.ts";
    5  
    6  // FACTORY:BEGIN bank-row
    7  /**
    8   * One bank, as <li> holding, in order:
    9   * - <p className="merchant">{bank.name}</p>
   10   * - <p className="note">Last synced {new Date(bank.syncedAt).toLocaleString()}</p>, or the text
   11   *   "Not synced yet" when syncedAt is null (one text node: use a template string);
   12   * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
   13   * - when skippedAccounts > 0: <p className="note"> with exactly
   14   *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
   15   *   (one template string).
   16   * The name and errors are only ever React children, never HTML.
   17   */
   18  export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
   19    throw new Error("not implemented");
   20  }
   21  // FACTORY:END bank-row
   22  
   23  // FACTORY:BEGIN banks-section
   24  /**
   25   * <section className="banks" aria-labelledby="banks-heading"> with, in order:
   26   * - <h2 id="banks-heading">Banks</h2>
   27   * - from {banks, problem, connect, cancel, sync} = useBanks(token, onLocked); while banks is null
   28   *   only the heading and the problem alert are shown.
   29   * - when banks.setup: <p className="banks-setup">{banks.setup}</p> and no buttons at all.
   30   *   Else <div className="bank-actions"> with <button type="button">Connect a bank</button> and, only
   31   *   when banks.banks has an item, <button type="button">Sync</button>. Both have
   32   *   aria-disabled={banks.status !== "idle"} (never the `disabled` attribute) and their click does
   33   *   nothing while not idle.
   34   * - when banks.linkUrl: <div className="bank-link"> with
   35   *   <a href={banks.linkUrl} target="_blank" rel="noopener noreferrer">Continue to Plaid</a>,
   36   *   <p>Finish in the Plaid tab, then come back here.</p> and <button type="button">Cancel</button>
   37   *   (calls cancel(), and focuses the "Connect a bank" button through a ref, since this button goes).
   38   * - when banks.status is "syncing": <p role="status">Syncing...</p>
   39   * - <p role="alert" className="banks-error"> for banks.error, and one for `problem`, each only when
   40   *   not null.
   41   * - when banks.banks has an item: <ul className="rules"> with <BankRow key={bank.id} bank={bank} />
   42   *   for each.
   43   */
   44  export function BanksSection({ token, onLocked }: { token: string; onLocked: () => void }): ReactElement {
   45    throw new Error("not implemented");
   46  }
   47  // FACTORY:END banks-section
```

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me also check the load.ts file to see the NOT_RUNNING constant:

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
   76  /**
   77   * Requests "/api/revision" once with fetch, passing `signal` and the header
   78   * Authorization: "Bearer <token>". Status 200: the `revision` of the reply's JSON (null if it is
   79   * not a number). Status 401: "locked". Any other status, or fetch or reading the reply failing
   80   * (also when aborted): null. Never rejects.
   81   */
   82  export async function loadRevision(token: string, signal: AbortSignal): Promise<number | "locked" | null> {
   83    try {
   84      const response = await fetch("/api/revision", {
   85        headers: { Authorization: `Bearer ${token}` },
   86        signal,
   87      });
   88  
   89      if (response.status === 200) {
   90        const data = await response.json();
   91        if (typeof data.revision === "number") {
   92          return data.revision;
   93        }
   94  
```

## Turn 5 (tool_calls)

### Thinking

Now I have a clear understanding of what needs to be done. Let me analyze the requirements:

1. **requestBanks**: Similar to `requestChat` but with a boolean `post` flag instead of a body. When `post` is true, it sends a POST request with method "POST", "Content-Type": "application/json", and body "{}".

2. **useBanks**: Similar to `useChat` but with some differences:
   - Uses `BANKS_POLL_MS` instead of `CHAT_POLL_MS` and `CHAT_RETRY_MS` (there's only one poll interval)
   - Has `connect()`, `cancel()`, and `sync()` instead of `send()`, `stop()`, `reset()`
   - POST endpoints are "/api/banks/connect", "/api/banks/cancel", "/api/banks/sync"
   - While one action is in flight, further connect or sync calls do nothing; cancel is always sent
   - The `problem` handling is different: a failed GET shows its message and a successful GET clears it. A failed POST shows its message and stays until the user's next action is sent (a successful GET does not clear it).

Let me re-read the doc comment for useBanks more carefully:

- "ok" reply sets banks; if banks.status isn't "idle", GET again BANKS_POLL_MS later
- "locked": onLocked(), no more requests
- failed GET: show message, GET again BANKS_POLL_MS later (banks is kept); next successful reply clears that message
- failed POST: show message, GET "/api/banks" once at once to learn current state; that message stays until user's next action is sent (a successful GET does not clear it)
- problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
- connect(), cancel(), sync() POST to their respective endpoints with "{}"; each clears the action message when it is sent
- While one action is in flight, further connect or sync calls do nothing; cancel is always sent


- I need a request counter to track which replies are stale, clear any pending timer before starting a new request, and abort all requests when the component unmounts or token changes. The onLocked callback should be stored in a ref to avoid stale state issues.

Let me implement requestBanks first:

```typescript
export async function requestBanks(token: string, path: string, post: boolean, signal: AbortSignal): Promise<BankResult> {
  try {
    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
    if (post) {
      init.method = "POST";
      init.headers = { ...init.headers, "Content-Type": "application/json" };
      init.body = "{}";
    }
    const response = await fetch(path, init);
    if (response.status === 200) {
      const banks: BankState = await response.json();
      return { status: "ok", banks };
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

Now for useBanks, I need to handle the state management carefully. The key distinction is separating action errors from GET errors—when a POST fails, that error message persists until the user triggers another action, but a successful GET only clears GET errors, not action errors. I'll track the active request with a counter and abort controller, clear any pending timer before making new requests, and store the onLocked callback in a ref to prevent stale closures.

The hook manages `banks` and `problem` state, with `problem` holding either the action's error message or the most recent GET error. When an action succeeds, its message gets cleared; when a GET succeeds, only its own message is cleared. The `connect`, `cancel`, and `sync` functions each POST to their respective endpoints and clear the action message on send, with `cancel` always executing even while another action is in flight.

I need to track the request number before each request starts, and ignore any replies that arrive from older requests. There's only one timer at a time, and it gets cleared whenever a new request begins. After every async operation, I check if the signal was aborted and bail out if so. The hook uses a single AbortController to cancel all pending requests on unmount or token change, and stores the `onLocked` callback in a ref so updates don't trigger re-renders. All action functions are wrapped in refs to prevent stale closures in timers.

### Reply

Now I have a complete understanding. Let me implement both functions.

### Tool write_function

```
{"marker":"request-banks","code":"export async function requestBanks(token: string, path: string, post: boolean, signal: AbortSignal): Promise<BankResult> {\n  try {\n    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };\n    if (post) {\n      init.method = \"POST\";\n      init.headers = { ...init.headers, \"Content-Type\": \"application/json\" };\n      init.body = \"{}\";\n    }\n    const response = await fetch(path, init);\n    if (response.status === 200) {\n      const banks: BankState = await response.json();\n      return { status: \"ok\", banks };\n    }\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 30 lines between the request-banks markers; still to write: use-banks
```

## Turn 6 (tool_calls)

### Thinking

Now let me implement useBanks. This is more complex. Let me think through the logic carefully:

1. State: `banks` (BankState | null), `problem` (string | null)
2. Refs: `onLockedRef`, `abortControllerRef`, `timerRef`, `requestNumberRef`, `appliedRequestNumberRef`, `connectSyncInFlightRef`
3. The `problem` field holds either:
   - The action's error message (if a connect/sync/cancel failed)
   - The GET's error message (if a GET failed and no action error exists)
   - null

Key rules:
- "ok" reply: sets banks, clears GET problem, schedules poll if not idle
- "locked": calls onLocked, no more requests
- failed GET: shows message (if no action message), retries after BANKS_POLL_MS
- failed POST: shows message, does a GET to learn current state, message stays until next action
- connect() and sync(): while in flight, further calls do nothing; cancel is always sent
- Each action clears the action message when sent
- Request counter numbered before sending
- At most one timer pending
- After every await, check if signal aborted

Let me implement this carefully:

### Tool write_function

```
{"marker":"use-banks","code":"export function useBanks(token: string, onLocked: () => void): BankControls {\n  const [banks, setBanks] = useState<BankState | null>(null);\n  const [problem, setProblem] = useState<string | null>(null);\n\n  const onLockedRef = useRef(onLocked);\n  onLockedRef.current = onLocked;\n\n  const abortControllerRef = useRef<AbortController | null>(null);\n  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);\n  const requestNumberRef = useRef(0);\n  const appliedRequestNumberRef = useRef(-1);\n  const connectSyncInFlightRef = useRef(false);\n\n  const clearTimer = () => {\n    if (timerRef.current) {\n      clearTimeout(timerRef.current);\n      timerRef.current = null;\n    }\n  };\n\n  const applyResult = (result: BankResult, requestNumber: number) => {\n    if (requestNumber <= appliedRequestNumberRef.current) {\n      return;\n    }\n    clearTimer();\n    if (result.status === \"ok\") {\n      appliedRequestNumberRef.current = requestNumber;\n      setBanks(result.banks);\n      // Clear GET problem but not action problem\n      // We need to distinguish: only clear if there's no action message\n      // Actually, a successful GET clears the GET message. The action message stays until next action.\n      // But how do we know if the current problem is from GET or action?\n      // The rule says: \"the next successful reply clears that message\" for GET failures.\n      // For POST failures: \"that message stays until the user's next action is sent\"\n      // So we need separate tracking. Let's track actionProblem separately.\n    } else if (result.status === \"error\") {\n      appliedRequestNumberRef.current = requestNumber;\n      setProblem(result.message);\n      timerRef.current = setTimeout(() => {\n        loadBanks();\n      }, BANKS_POLL_MS);\n    } else if (result.status === \"locked\") {\n      onLockedRef.current();\n    }\n  };\n\n  // We need separate tracking for action problem vs GET problem\n  // But the state only has one `problem` field. Let me re-read the requirements.\n  // \"problem is the action's message if there is one, else the GET's, else null. Keep the two apart.\"\n  // So we need internal state to track which is active.\n  // Actually, let me use a ref for actionProblem.\n\n  const actionProblemRef = useRef<string | null>(null);\n\n  // Redefine applyResult with proper problem handling\n  const applyOk = (result: BankResult & { status: \"ok\" }, requestNumber: number) => {\n    if (requestNumber <= appliedRequestNumberRef.current) {\n      return;\n    }\n    clearTimer();\n    appliedRequestNumberRef.current = requestNumber;\n    setBanks(result.banks);\n    // Clear GET problem (not action problem)\n    if (actionProblemRef.current === null) {\n      setProblem(null);\n    }\n    if (result.banks.status !== \"idle\") {\n      timerRef.current = setTimeout(() => {\n        loadBanks();\n      }, BANKS_POLL_MS);\n    }\n  };\n\n  const applyError = (result: BankResult & { status: \"error\"; message: string }, requestNumber: number) => {\n    if (requestNumber <= appliedRequestNumberRef.current) {\n      return;\n    }\n    clearTimer();\n    appliedRequestNumberRef.current = requestNumber;\n    setProblem(result.message);\n    timerRef.current = setTimeout(() => {\n      loadBanks();\n    }, BANKS_POLL_MS);\n  };\n\n  const applyLocked = () => {\n    onLockedRef.current();\n  };\n\n  const loadBanks = () => {\n    clearTimer();\n    const requestNumber = ++requestNumberRef.current;\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) return;\n\n    requestBanks(token, \"/api/banks\", false, signal).then((result) => {\n      if (signal.aborted) return;\n      if (result.status === \"ok\") {\n        applyOk(result, requestNumber);\n      } else if (result.status === \"error\") {\n        applyError(result, requestNumber);\n      } else {\n        applyLocked();\n      }\n    });\n  };\n\n  useEffect(() => {\n    if (!token) {\n  
```

→

```
OK: wrote 294 lines between the use-banks markers; all functions written
```

## Stopped: every marker written
