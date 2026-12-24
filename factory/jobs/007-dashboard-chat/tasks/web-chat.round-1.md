target: packages/web/src/chat.ts
markers: use-chat

## Functions
```ts
// FACTORY:BEGIN use-chat
/**
 * A React hook for the conversation. With a null token it makes no request and send resolves
 * false. Otherwise, in an effect on [token], it loads GET "/api/chat" once. After each reply that
 * is applied:
 * - "ok": chat = result.chat, problem = null; if chat.status is "working", GET "/api/chat" again
 *   CHAT_POLL_MS later (setTimeout, never setInterval); if "idle", no more requests;
 * - "error": problem = result.message (chat is kept), GET "/api/chat" again CHAT_RETRY_MS later;
 * - "locked": onLocked(), and no more requests.
 * At most one timer is pending: starting any request clears it, and so does applying a reply
 * (before it schedules its own). Every request, POSTs included, gets its number from a counter
 * BEFORE it is sent (before the await); a reply whose number is lower than that of an applied
 * reply is ignored completely, so an older reply never replaces a newer one. A failed send, stop
 * or reset is an "error" reply like any other: problem is set and the GET retry is scheduled.
 * After every await, if that request's signal is aborted, nothing at all is done (no state, no
 * timer, no onLocked): an aborted fetch looks like a failure and must not start a retry.
 * send(text): POST "/api/chat/send" with { text }; resolves true if that reply was "ok", else
 * false (also after unmounting). While one send is in flight, another resolves false without a
 * request. stop(): POST "/api/chat/stop" with {}. reset(): POST "/api/chat/new" with {}. Their
 * replies are applied by the same rules.
 * Unmounting (or a new token) clears the timer, aborts all requests with one AbortController and
 * ignores whatever arrives later. Keep `onLocked` in a ref so a new callback restarts nothing.
 */
export function useChat(token: string | null, onLocked: () => void): ChatControls {
  const [chat, setChat] = useState<ChatState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const onLockedRef = useRef(onLocked);
  onLockedRef.current = onLocked;

  const abortControllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNumberRef = useRef(0);
  const appliedRequestNumberRef = useRef(-1);
  const sendInFlightRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const applyResult = (result: ChatResult, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) {
      return;
    }
    if (result.status === "ok") {
      appliedRequestNumberRef.current = requestNumber;
      setChat(result.chat);
      setProblem(null);
      if (result.chat.status === "working") {
        clearTimer();
        timerRef.current = setTimeout(() => {
          loadChat();
        }, CHAT_POLL_MS);
      }
    } else if (result.status === "error") {
      appliedRequestNumberRef.current = requestNumber;
      setProblem(result.message);
      clearTimer();
      timerRef.current = setTimeout(() => {
        loadChat();
      }, CHAT_RETRY_MS);
    } else if (result.status === "locked") {
      onLockedRef.current();
    }
  };

  const loadChat = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestChat(token!, "/api/chat", undefined, signal).then((result) => {
      applyResult(result, requestNumber);
    });
  };

  useEffect(() => {
    if (!token) {
      clearTimer();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = null;
      return;
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    appliedRequestNumberRef.current = -1;

    loadChat();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  const send = async (text: string): Promise<boolean> => {
    if (!token) return false;
    if (sendInFlightRef.current) return false;

    sendInFlightRef.current = true;

    try {
      const signal = abortControllerRef.current?.signal;
      if (!signal) {
        sendInFlightRef.current = false;
        return false;
      }

      const result = await requestChat(token, "/api/chat/send", { text }, signal);
      sendInFlightRef.current = false;

      if (result.status === "ok") {
        const requestNumber = ++requestNumberRef.current;
        appliedRequestNumberRef.current = requestNumber;
        setChat(result.chat);
        setProblem(null);
        if (result.chat.status === "working") {
          clearTimer();
          timerRef.current = setTimeout(() => {
            loadChat();
          }, CHAT_POLL_MS);
        }
        return true;
      } else if (result.status === "error") {
        setProblem(result.message);
        return false;
      } else {
        onLockedRef.current();
        return false;
      }
    } catch {
      sendInFlightRef.current = false;
      return false;
    }
  };

  const stop = async () => {
    if (!token) return;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const result = await requestChat(token, "/api/chat/stop", {}, signal);
    const requestNumber = ++requestNumberRef.current;
    applyResult(result, requestNumber);
  };

  const reset = async () => {
    if (!token) return;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const result = await requestChat(token, "/api/chat/new", {}, signal);
    const requestNumber = ++requestNumberRef.current;
    applyResult(result, requestNumber);
  };

  return { chat, problem, send, stop, reset };
}
// FACTORY:END use-chat
```

## Output
```
x makes nothing more after unmount with a load / stop / reset in flight
x does not retry a load that was aborted by unmounting
x ignores a send / stop / reset reply that is older than an applied poll
x retries 2 seconds after a failed send, also when idle
x shows Stop after a send is refused because another tab is working
```

## Diagnosis and fixes
1. An aborted request resolves as status "error", so it schedules a retry forever. After EVERY await (load, send, stop, reset): `if (signal.aborted) return;` (send returns false) using the same signal that was passed to requestChat.
2. send, stop and reset take their request number after the reply arrives. Take it BEFORE the await, and clear the pending timer there.
3. A failed send only calls setProblem. Pass every send result ("ok", "error", "locked") through the same apply function as the other requests, so an error schedules the retry; then return result.status === "ok" (true even if the reply was older and ignored).
4. In the apply function, clear any pending timer for every applied reply before deciding whether to schedule a new one.

## Context
requestChat and ChatResult: the same file, above the function.

## Tests
packages/web/src/chat.test.tsx: describe 'useChat', 'useChat: replies and timers'.

## Constraints
Keep all other behaviour, and follow the doc comments, which are updated. No new functions at module level, no new imports, no `any`.
