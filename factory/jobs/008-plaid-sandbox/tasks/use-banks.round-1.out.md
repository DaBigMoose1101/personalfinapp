# patch use-banks.round-1

target: packages/web/src/banks.ts
markers: use-banks

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `useBanks` function in `packages/web/src/banks.ts`.
I need to rewrite the function body according to the diagnosis and fix instructions.

Let's break down the requirements:
1. State: `actionProblem` (string | null), `loadProblem` (string | null). Return `problem: actionProblem ?? loadProblem`.
2. Successful reply (GET or POST): `setBanks`, `setLoadProblem(null)`; never touches `actionProblem`.
   Failed GET: only `setLoadProblem(message)`.
   Failed POST: only `setActionProblem(message)`, then `loadBanks()` once.
3. One local `send(path: string): Promise<void>` used by connect, cancel, sync:
   - `setActionProblem(null)`
   - take a request number
   - `clearTimer()`
   - `await requestBanks(token, path, true, signal)`
   - then `apply`
   - Follow-up GET is just `loadBanks()`.
4. connect and sync do nothing while in-flight ref is set; set it before `await send(...)`, clear after. cancel just calls `send`.
5. One `apply(result, requestNumber, post)` function:
   - ignore if `requestNumber <= appliedRef.current`
   - "locked": `onLockedRef.current()` (no more requests)
   - else set `appliedRef`, `clearTimer()`, and:
     - ok: `setBanks`, `setLoadProblem(null)`; if `result.banks.status !== "idle"` schedule `loadBanks` after `BANKS_POLL_MS`
     - error on GET: `setLoadProblem(message)` and schedule `loadBanks` after `BANKS_POLL_MS`
     - error on POST: `setActionProblem(message)` then `loadBanks()`
6. Effect on `[token]`: new AbortController, reset `appliedRef` and in-flight ref, set both problems to null, `loadBanks()`; cleanup clears timer and aborts.
7. Delete old functions and comments. Keep comments short.

Let's look at the existing code structure to ensure I keep the signature and imports/types correct.
The function signature is `export function useBanks(token: string, onLocked: () => void): BankControls`
It uses `useState`, `useRef`, `useEffect`.
It uses `requestBanks`, `BANKS_POLL_MS`.
It returns `{ banks, problem, connect, cancel, sync }`.

Let's draft the code carefully.

```ts
export function useBanks(token: string, onLocked: () => void): BankControls {
  const [banks, setBanks] = useState<BankState | null>(null);
  const [actionProblem, setActionProblem] = useState<string | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);

  const onLockedRef = useRef(onLocked);
  onLockedRef.current = onLocked;

  const abortControllerRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestNumberRef = useRef(0);
  const appliedRequestNumberRef = useRef(-1);
  const connectSyncInFlightRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const apply = (result: BankResult, requestNumber: number, isPost: boolean) => {
    if (requestNumber <= appliedRequestNumberRef.current) return;
    clearTimer();
    appliedRequestNumberRef.current = requestNumber;

    if (result.status === "locked") {
      onLockedRef.current();
      return;
    }

    if (result.status === "ok") {
      setBanks(result.banks);
      setLoadProblem(null);
      if (result.banks.status !== "idle") {
        timerRef.current = setTimeout(() => loadBanks(), BANKS_POLL_MS);
      }
    } else if (result.status === "error") {
      if (isPost) {
        setActionProblem(result.message);
        loadBanks();
      } else {
        setLoadProblem(result.message);
        timerRef.current = setTimeout(() => loadBanks(), BANKS_POLL_MS);
      }
    }
  };

  const loadBanks = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestBanks(token, "/api/banks", false, signal).then((result) => {
      if (signal.aborted) return;
      apply(result, requestNumber, false);
    });
  };

  const send = async (path: string): Promise<void> => {
    setActionProblem(null);
    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const result = await requestBanks(token, path, true, signal);
    if (signal.aborted) return;
    apply(result, requestNumber, true);
  };

  useEffect(() => {
    if (!token) {
      clearTimer();
      if (abortControllerRef.current) abortControllerRef.current.abort();
      abortControllerRef.current = null;
      return;
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    appliedRequestNumberRef.current = -1;
    connectSyncInFlightRef.current = false;
    setActionProblem(null);
    setLoadProblem(null);

    loadBanks();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  const connect = async () => {
    if (!token || connectSyncInFlightRef.current) return;
    connectSyncInFlightRef.current = true;
    await send("/api/banks/connect");
    connectSyncInFlightRef.current = false;
  };

  const cancel = async () => {
    if (!token) return;
    await send("/api/banks/cancel");
  };

  const sync = async () => {
    if (!token || connectSyncInFlightRef.current) return;
    connectSyncInFlightRef.current = true;
    await send("/api/banks/sync");
    connectSyncInFlightRef.current = false;
  };

  return { banks, problem: actionProblem ?? loadProblem, connect, cancel, sync };
}
```

Wait, check `send` function: it needs to handle the signal correctly. If `signal` is undefined, it returns early, but `connectSyncInFlightRef.current` should be cleared. In my draft, `connect` sets it to true, calls `send`, `send` returns early if signal is null, then `connect` sets it back to false. That works.

Check `apply` logic for POST error: "error on POST: setActionProblem(message) then loadBanks()". My code does exactly that.
Check `apply` logic for GET error: "error on GET: setLoadProblem(message) and schedule loadBanks after BANKS_POLL_MS". My code does that.
Check `apply` logic for ok: "ok: setBanks, setLoadProblem(null); if result.banks.status !== 'idle' schedule loadBanks after BANKS_POLL_MS". My code does that.
Check successful POST: "successful reply (GET or POST): setBanks, setLoadProblem(null); never touches actionProblem." My code does that.
Check failed GET: "only setLoadProblem(message)". My code does that.
Check failed POST: "only setActionProblem(message), then loadBanks() once". My code does that.

Wait, the diagnosis says: "When a POST fails and then the follow-up GET fails, the GET message replaces the action's message and never clears."
My fix uses separate state for `actionProblem` and `loadProblem`, and returns `actionProblem ?? loadProblem`. This correctly keeps them apart. When POST fails, `actionProblem` is set. When follow-up GET fails, `loadProblem` is set. The returned `problem` will be `actionProblem` because it's not null. When a new successful GET/POST happens, `loadProblem` is cleared, but `actionProblem` remains until the next action. This matches the requirement.

Let's double check the `send` function. The requirement says: "One local `send(path: string): Promise<void>` used by connect, cancel and sync: setActionProblem(null), take a request number, clearTimer, await requestBanks(token, path, true, signal), then apply. The follow-up GET is just `loadBanks()`; do not repeat its code."
My `send` does exactly this.

One detail: `connectSyncInFlightRef.current` is used to block connect/sync. In `connect` and `sync`, I set it to true before `await send(...)`, and clear it after. If `send` returns early due to no signal, it still clears it. That's fine.

Wait,

### Tool write_function

```
{"marker":"use-banks","code":"/**\n * A React hook modeled on useChat in chat.ts. In an effect on [token] it loads GET \"/api/banks\" once\n * with requestBanks. Then:\n * - an \"ok\" reply sets banks; if banks.status isn't \"idle\", GET \"/api/banks\" again BANKS_POLL_MS\n *   later (setTimeout, never setInterval); if \"idle\", no more requests;\n * - \"locked\": onLocked(), and no more requests;\n * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next\n *   successful reply clears that message;\n * - a failed POST (connect, cancel, sync): show its message, and GET \"/api/banks\" once at once to\n *   learn the current state; that message stays until the user's next action is sent (a successful\n *   GET does not clear it).\n * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.\n * connect(), cancel() and sync() POST \"/api/banks/connect\", \"/cancel\" and \"/sync\" with \"{}\"; each\n * clears the action message when it is sent. While one action is in flight, further connect or sync\n * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and\n * ignore a reply older than one already applied. At most one timer is pending: starting a request\n * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new\n * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref\n * so a new callback restarts nothing. Call every function through refs or define it so that timers\n * never use stale state.\n */\nexport function useBanks(token: string, onLocked: () => void): BankControls {\n  const [banks, setBanks] = useState<BankState | null>(null);\n  const [actionProblem, setActionProblem] = useState<string | null>(null);\n  const [loadProblem, setLoadProblem] = useState<string | null>(null);\n\n  const onLockedRef = useRef(onLocked);\n  onLockedRef.current = onLocked;\n\n  const abortControllerRef = useRef<AbortController | null>(null);\n  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);\n  const requestNumberRef = useRef(0);\n  const appliedRequestNumberRef = useRef(-1);\n  const connectSyncInFlightRef = useRef(false);\n\n  const clearTimer = () => {\n    if (timerRef.current) {\n      clearTimeout(timerRef.current);\n      timerRef.current = null;\n    }\n  };\n\n  const apply = (result: BankResult, requestNumber: number, isPost: boolean) => {\n    if (requestNumber <= appliedRequestNumberRef.current) return;\n    clearTimer();\n    appliedRequestNumberRef.current = requestNumber;\n\n    if (result.status === \"locked\") {\n      onLockedRef.current();\n      return;\n    }\n\n    if (result.status === \"ok\") {\n      setBanks(result.banks);\n      setLoadProblem(null);\n      if (result.banks.status !== \"idle\") {\n        timerRef.current = setTimeout(() => loadBanks(), BANKS_POLL_MS);\n      }\n    } else if (result.status === \"error\") {\n      if (isPost) {\n        setActionProblem(result.message);\n        loadBanks();\n      } else {\n        setLoadProblem(result.message);\n        timerRef.current = setTimeout(() => loadBanks(), BANKS_POLL_MS);\n      }\n    }\n  };\n\n  const loadBanks = () => {\n    clearTimer();\n    const requestNumber = ++requestNumberRef.current;\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) return;\n\n    requestBanks(token, \"/api/banks\", false, signal).then((result) => {\n      if (signal.aborted) return;\n      apply(result, requestNumber, false);\n    });\n  };\n\n  const send = async (path: string): Promise<void> => {\n    setActionProblem(null);\n    const requestNumber = ++requestNumberRef.current;\n    clearTimer();\n    const signal = abortControllerRef.current?.signal;\n    if (!signal) return;\n\n    const result = await requestBanks(token, path, true, signal);\n    if (signal.aborted) return;\n    apply(result, requestNumber, true);\n  };\n\n  u
```

→

```
OK: wrote 137 lines between the use-banks markers; all functions written
```

## Stopped: every marker written
