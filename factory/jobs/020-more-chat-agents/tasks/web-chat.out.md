# implement web-chat

target: packages/web/src/chat.ts
markers: use-chat-select

## Turn 1 (tool_calls)

### Thinking

Let me read the target file to understand the context, especially the `reset()` function and the types/constants/helpers available.

### Tool read_file

```
{"path":"packages/web/src/chat.ts"}
```

→

```
    1  // The dashboard chat's requests and state.
    2  import type { ChatAgentId, ChatState } from "@finapp/shared/chat";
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
   22    select(agent: ChatAgentId): void;
   23  };
   24  
   25  /**
   26   * One chat request. With `body` undefined: a GET of `path` with the header Authorization:
   27   * "Bearer <token>". Otherwise a POST with also "Content-Type": "application/json" and
   28   * JSON.stringify(body). Both pass `signal`. Resolves to: status 200: { status: "ok", chat: the
   29   * reply's JSON }; 401: { status: "locked" }; any other status: { status: "error", message: the
   30   * reply's text }; fetch or reading the reply failing (also when aborted): { status: "error",
   31   * message: NOT_RUNNING }. Never rejects.
   32   */
   33  export async function requestChat(token: string, path: string, body: unknown, signal: AbortSignal): Promise<ChatResult> {
   34    try {
   35      const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
   36      if (body !== undefined) {
   37        init.method = "POST";
   38        init.headers = { ...init.headers, "Content-Type": "application/json" };
   39        init.body = JSON.stringify(body);
   40      }
   41      const response = await fetch(path, init);
   42      if (response.status === 200) {
   43        const chat: ChatState = await response.json();
   44        return { status: "ok", chat };
   45      }
   46      if (response.status === 401) {
   47        return { status: "locked" };
   48      }
   49      const text = await response.text();
   50      return { status: "error", message: text };
   51    } catch {
   52      return { status: "error", message: NOT_RUNNING };
   53    }
   54  }
   55  
   56  /**
   57   * A React hook for the conversation. With a null token it makes no request and send resolves
   58   * false. Otherwise, in an effect on [token], it loads GET "/api/chat" once. After each reply that
   59   * is applied:
   60   * - "ok": chat = result.chat, problem = null; if chat.status is "working", GET "/api/chat" again
   61   *   CHAT_POLL_MS later (setTimeout, never setInterval); if "idle", no more requests;
   62   * - "error": problem = result.message (chat is kept), GET "/api/chat" again CHAT_RETRY_MS later;
   63   * - "locked": onLocked(), and no more requests.
   64   * At most one timer is pending: starting any request clears it, and so does applying a reply
   65   * (before it schedules its own). Every request, POSTs included, gets its number from a counter
   66   * BEFORE it is sent (before the await); a reply whose number is lower than that of an applied
   67   * reply is ignored completely, so an older reply never replaces a newer one. A failed send, stop
   68   * or reset is an "error" reply like any other: problem is set and the GET retry is scheduled.
   69   * After every await, if that request's signal is aborted, nothing at all is done (no state, no
   70   * timer, no onLocked): an aborted fetch looks like a failure and must not start a retry.
   71   * send(text): POST "/api/chat/send" with { text }; resolves true if that reply was "ok", else
   72   * false (also after unmounting). While one send is in flight, another resolves false without a
   73   * request. stop(): POS
```

## Turn 2 (tool_calls)

### Thinking

Now I can see the pattern clearly. The `select` function should follow the same pattern as `reset()`:

1. Check if token exists, return early if not
2. Get the signal from abortControllerRef
3. Check if signal exists, return early if not
4. Increment requestNumberRef and clearTimer() before the await
5. await requestChat with POST "/api/chat/agent" and body { agent }
6. After await, check if signal is aborted, return early if so
7. Otherwise call applyResult(result, requestNumber)

Let me write the function.

### Tool write_function

```
{"marker":"use-chat-select","code":"  async function select(agent: ChatAgentId): Promise<void> {\n    if (!token) return;\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) return;\n\n    const requestNumber = ++requestNumberRef.current;\n    clearTimer();\n    const result = await requestChat(token, \"/api/chat/agent\", { agent }, signal);\n\n    if (signal.aborted) return;\n\n    applyResult(result, requestNumber);\n  }"}
```

→

```
OK: wrote 18 lines between the use-chat-select markers; all functions written
```

## Stopped: every marker written
