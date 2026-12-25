# implement banks.ts-web

target: packages/web/src/banks.ts
markers: request-banks, use-revision-reload, banks-send, reload-unless-posting, banks-sign-in

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief carefully:

1. **request-banks**: Modify `requestBanks` to accept a `body` parameter (default `"{}"`) and use it when `post` is true.

2. **use-revision-reload**: A React hook that calls `onChange()` when `revision` changes (not on first render, not on same value). Uses a ref to track the last seen revision.

3. **banks-send**: Nested inside `useBanks`, uses refs and helpers from the hook's scope. Needs to track `postsInFlightRef`, increment it before the request, decrement after. Also needs to handle `signal.aborted` check.

4. **reload-unless-posting**: Calls `loadBanks()` unless `postsInFlightRef.current > 0`.

5. **banks-sign-in**: Guarded like `connect`, sets `connectSyncInFlightRef`, calls `send`, clears it.

Let me look at the existing file to understand the context better.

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
   23  // FACTORY:BEGIN request-banks
   24  /**
   25   * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
   26   * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
   27   * and `body` as the body. Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
   28   * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
   29   * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
   30   * rejects.
   31   */
   32  export async function requestBanks(
   33    token: string,
   34    path: string,
   35    post: boolean,
   36    signal: AbortSignal,
   37    body: string = "{}",
   38  ): Promise<BankResult> {
   39    throw new Error("not implemented");
   40  }
   41  // FACTORY:END request-banks
   42  
   43  // FACTORY:BEGIN use-revision-reload
   44  /**
   45   * A React hook: calls onChange() once, in an effect, each time `revision` differs from the value of
   46   * the previous render. Never on the first render, and not on a re-render with the same value. Use a
   47   * ref holding the last seen revision (start it with the first render's value) and a useEffect on
   48   * [revision] that compares, stores and calls. The onChange of the current render is the one called.
   49   * An undefined revision that stays undefined never calls it.
   50   */
   51  function useRevisionReload(revision: number | undefined, onChange: () => void): void {
   52    throw new Error("not implemented");
   53  }
   54  // FACTORY:END use-revision-reload
   55  
   56  /**
   57   * A React hook modeled on useChat in chat.ts. signIn(bankId) POSTs "/api/banks/sign-in" with
   58   * { bankId }, guarded like connect. When `revision` (from the overview) changes after the first
   59   * render, GET "/api/banks" once, unless an action's POST is in flight. In an effect on [token] it loads GET "/api/banks" once
   60   * with requestBanks. Then:
   61   * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
   62   *   later (setTimeout, never setInterval); if "idle", no more requests;
   63   * - "locked": onLocked(), and no more requests;
   64   * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
   65   *   successful reply clears that message;
   66   * - a failed POST (connect, cancel, sync): show its message, and GET "/api/banks" once at once to
   67   *   learn the current state; that message stays until the user's next action is sent (a successful
   68   *   GET does not clear it).
   69   * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
   70   * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
   71   * clears the action message when it is sent. While one action is in flight, further connect or sync
   72   * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
   73   * ignore a reply older than one already applied. At most one timer is pending: starting a request
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the full context. Let me implement each function:

1. **request-banks**: The existing code needs to be updated to accept a `body` parameter and use it when `post` is true. The current implementation doesn't use `body` at all.

2. **use-revision-reload**: A hook that uses a ref to track the last revision and calls `onChange` when the revision changes (but not on first render).

3. **banks-send**: Nested inside `useBanks`, needs to:
   - setActionProblem(null)
   - requestNumber = ++requestNumberRef.current
   - clearTimer()
   - signal = abortControllerRef.current?.signal, return if none
   - postsInFlightRef.current++
   - result = await requestBanks(token, path, true, signal, body)
   - postsInFlightRef.current-- (before any return)
   - If signal.aborted, do nothing more
   - Else apply(result, requestNumber, true)
   - An undefined `body` means requestBanks' default "{}"

4. **reload-unless-posting**: Calls loadBanks() unless postsInFlightRef.current > 0.

5. **banks-sign-in**: Guarded like connect, sets connectSyncInFlightRef, calls send, clears it.

Let me write each function:

### Tool write_function

```
{"marker":"request-banks","code":"export async function requestBanks(\n  token: string,\n  path: string,\n  post: boolean,\n  signal: AbortSignal,\n  body: string = \"{}\",\n): Promise<BankResult> {\n  try {\n    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };\n    if (post) {\n      init.method = \"POST\";\n      init.headers = { ...init.headers, \"Content-Type\": \"application/json\" };\n      init.body = body;\n    }\n    const response = await fetch(path, init);\n    if (response.status === 200) {\n      const banks: BankState = await response.json();\n      return { status: \"ok\", banks };\n    }\n    if (response.status === 401) {\n      return { status: \"locked\" };\n    }\n    const text = await response.text();\n    return { status: \"error\", message: text };\n  } catch {\n    return { status: \"error\", message: NOT_RUNNING };\n  }\n}"}
```

→

```
OK: wrote 36 lines between the request-banks markers; still to write: use-revision-reload, banks-send, reload-unless-posting, banks-sign-in
```

### Tool write_function

```
{"marker":"use-revision-reload","code":"function useRevisionReload(revision: number | undefined, onChange: () => void): void {\n  const lastRevisionRef = useRef(revision);\n\n  useEffect(() => {\n    const last = lastRevisionRef.current;\n    lastRevisionRef.current = revision;\n\n    if (last === undefined) return;\n    if (revision === undefined) return;\n    if (revision === last) return;\n\n    onChange();\n  }, [revision, onChange]);\n}"}
```

→

```
OK: wrote 21 lines between the use-revision-reload markers; still to write: banks-send, reload-unless-posting, banks-sign-in
```

### Tool write_function

```
{"marker":"banks-send","code":"    async function send(path: string, body?: string): Promise<void> {\n      setActionProblem(null);\n      const requestNumber = ++requestNumberRef.current;\n      clearTimer();\n      const signal = abortControllerRef.current?.signal;\n      if (!signal) return;\n\n      postsInFlightRef.current++;\n      const result = await requestBanks(token, path, true, signal, body);\n      postsInFlightRef.current--;\n      if (signal.aborted) return;\n      apply(result, requestNumber, true);\n    }"}
```

→

```
OK: wrote 20 lines between the banks-send markers; still to write: reload-unless-posting, banks-sign-in
```

### Tool write_function

```
{"marker":"reload-unless-posting","code":"    function reloadUnlessPosting(): void {\n      if (postsInFlightRef.current > 0) return;\n      loadBanks();\n    }"}
```

→

```
OK: wrote 8 lines between the reload-unless-posting markers; still to write: banks-sign-in
```

### Tool write_function

```
{"marker":"banks-sign-in","code":"    async function signIn(bankId: string): Promise<void> {\n      if (!token || connectSyncInFlightRef.current) return;\n      connectSyncInFlightRef.current = true;\n      await send(\"/api/banks/sign-in\", JSON.stringify({ bankId }));\n      connectSyncInFlightRef.current = false;\n    }"}
```

→

```
OK: wrote 10 lines between the banks-sign-in markers; all functions written
```

## Stopped: every marker written
