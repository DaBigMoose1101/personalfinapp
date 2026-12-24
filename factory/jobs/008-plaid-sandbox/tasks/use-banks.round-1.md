target: packages/web/src/banks.ts
markers: use-banks

## Current code

```ts
// FACTORY:BEGIN use-banks
/**
 * A React hook modeled on useChat in chat.ts. In an effect on [token] it loads GET "/api/banks" once
 * with requestBanks. Then:
 * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
 *   later (setTimeout, never setInterval); if "idle", no more requests;
 * - "locked": onLocked(), and no more requests;
 * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
 *   successful reply clears that message;
 * - a failed POST (connect, cancel, sync): show its message, and GET "/api/banks" once at once to
 *   learn the current state; that message stays until the user's next action is sent (a successful
 *   GET does not clear it).
 * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
 * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
 * clears the action message when it is sent. While one action is in flight, further connect or sync
 * calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
 * ignore a reply older than one already applied. At most one timer is pending: starting a request
 * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new
 * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref
 * so a new callback restarts nothing. Call every function through refs or define it so that timers
 * never use stale state.
 */
export function useBanks(token: string, onLocked: () => void): BankControls {
  const [banks, setBanks] = useState<BankState | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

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

  const applyResult = (result: BankResult, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) {
      return;
    }
    clearTimer();
    if (result.status === "ok") {
      appliedRequestNumberRef.current = requestNumber;
      setBanks(result.banks);
      // Clear GET problem but not action problem
      // We need to distinguish: only clear if there's no action message
      // Actually, a successful GET clears the GET message. The action message stays until next action.
      // But how do we know if the current problem is from GET or action?
      // The rule says: "the next successful reply clears that message" for GET failures.
      // For POST failures: "that message stays until the user's next action is sent"
      // So we need separate tracking. Let's track actionProblem separately.
    } else if (result.status === "error") {
      appliedRequestNumberRef.current = requestNumber;
      setProblem(result.message);
      timerRef.current = setTimeout(() => {
        loadBanks();
      }, BANKS_POLL_MS);
    } else if (result.status === "locked") {
      onLockedRef.current();
    }
  };

  // We need separate tracking for action problem vs GET problem
  // But the state only has one `problem` field. Let me re-read the requirements.
  // "problem is the action's message if there is one, else the GET's, else null. Keep the two apart."
  // So we need internal state to track which is active.
  // Actually, let me use a ref for actionProblem.

  const actionProblemRef = useRef<string | null>(null);

  // Redefine applyResult with proper problem handling
  const applyOk = (result: BankResult & { status: "ok" }, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) {
      return;
    }
    clearTimer();
    appliedRequestNumberRef.current = requestNumber;
    setBanks(result.banks);
    // Clear GET problem (not action problem)
    if (actionProblemRef.current === null) {
      setProblem(null);
    }
    if (result.banks.status !== "idle") {
      timerRef.current = setTimeout(() => {
        loadBanks();
      }, BANKS_POLL_MS);
    }
  };

  const applyError = (result: BankResult & { status: "error"; message: string }, requestNumber: number) => {
    if (requestNumber <= appliedRequestNumberRef.current) {
      return;
    }
    clearTimer();
    appliedRequestNumberRef.current = requestNumber;
    setProblem(result.message);
    timerRef.current = setTimeout(() => {
      loadBanks();
    }, BANKS_POLL_MS);
  };

  const applyLocked = () => {
    onLockedRef.current();
  };

  const loadBanks = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestBanks(token, "/api/banks", false, signal).then((result) => {
      if (signal.aborted) return;
      if (result.status === "ok") {
        applyOk(result, requestNumber);
      } else if (result.status === "error") {
        applyError(result, requestNumber);
      } else {
        applyLocked();
      }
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
    actionProblemRef.current = null;
    setProblem(null);

    loadBanks();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  const connect = async () => {
    if (!token) return;
    if (connectSyncInFlightRef.current) return;

    connectSyncInFlightRef.current = true;
    actionProblemRef.current = null;
    setProblem(null);

    const signal = abortControllerRef.current?.signal;
    if (!signal) {
      connectSyncInFlightRef.current = false;
      return;
    }

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestBanks(token, "/api/banks/connect", true, signal);

    if (signal.aborted) {
      connectSyncInFlightRef.current = false;
      return;
    }

    if (result.status === "ok") {
      applyOk(result, requestNumber);
    } else if (result.status === "error") {
      actionProblemRef.current = result.message;
      setProblem(result.message);
      // Do a GET to learn current state
      const getSignal = abortControllerRef.current?.signal;
      if (getSignal) {
        const getNumber = ++requestNumberRef.current;
        requestBanks(token, "/api/banks", false, getSignal).then((getResult) => {
          if (getSignal.aborted) return;
          if (getResult.status === "ok") {
            applyOk(getResult, getNumber);
          } else if (getResult.status === "error") {
            applyError(getResult, getNumber);
          } else {
            applyLocked();
          }
        });
      }
    } else {
      applyLocked();
    }

    connectSyncInFlightRef.current = false;
  };

  const cancel = async () => {
    if (!token) return;

    actionProblemRef.current = null;
    setProblem(null);

    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestBanks(token, "/api/banks/cancel", true, signal);

    if (signal.aborted) return;

    if (result.status === "ok") {
      applyOk(result, requestNumber);
    } else if (result.status === "error") {
      actionProblemRef.current = result.message;
      setProblem(result.message);
      // Do a GET to learn current state
      const getSignal = abortControllerRef.current?.signal;
      if (getSignal) {
        const getNumber = ++requestNumberRef.current;
        requestBanks(token, "/api/banks", false, getSignal).then((getResult) => {
          if (getSignal.aborted) return;
          if (getResult.status === "ok") {
            applyOk(getResult, getNumber);
          } else if (getResult.status === "error") {
            applyError(getResult, getNumber);
          } else {
            applyLocked();
          }
        });
      }
    } else {
      applyLocked();
    }
  };

  const sync = async () => {
    if (!token) return;
    if (connectSyncInFlightRef.current) return;

    connectSyncInFlightRef.current = true;
    actionProblemRef.current = null;
    setProblem(null);

    const signal = abortControllerRef.current?.signal;
    if (!signal) {
      connectSyncInFlightRef.current = false;
      return;
    }

    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const result = await requestBanks(token, "/api/banks/sync", true, signal);

    if (signal.aborted) {
      connectSyncInFlightRef.current = false;
      return;
    }

    if (result.status === "ok") {
      applyOk(result, requestNumber);
    } else if (result.status === "error") {
      actionProblemRef.current = result.message;
      setProblem(result.message);
      // Do a GET to learn current state
      const getSignal = abortControllerRef.current?.signal;
      if (getSignal) {
        const getNumber = ++requestNumberRef.current;
        requestBanks(token, "/api/banks", false, getSignal).then((getResult) => {
          if (getSignal.aborted) return;
          if (getResult.status === "ok") {
            applyOk(getResult, getNumber);
          } else if (getResult.status === "error") {
            applyError(getResult, getNumber);
          } else {
            applyLocked();
          }
        });
      }
    } else {
      applyLocked();
    }

    connectSyncInFlightRef.current = false;
  };

  return { banks, problem, connect, cancel, sync };
}
// FACTORY:END use-banks
```

## Diagnosis and fixes (from review)

Tests failing: "shows a failed connect/sync/cancel through a failed check and its retry" and "drops a failed check's message once a check succeeds after an action". When a POST fails and then the follow-up GET fails, the GET message replaces the action's message and never clears.
Rewrite the body, much shorter. Keep the signature and doc comment.
1. Two pieces of state: `actionProblem` (string | null) and `loadProblem` (string | null). Return `problem: actionProblem ?? loadProblem`. No actionProblemRef and no combined `problem` state.
2. A successful reply (GET or POST): setBanks, setLoadProblem(null); never touches actionProblem. A failed GET: only setLoadProblem(message). A failed POST: only setActionProblem(message), then loadBanks() once.
3. One local `send(path: string): Promise<void>` used by connect, cancel and sync: setActionProblem(null), take a request number, clearTimer, await requestBanks(token, path, true, signal), then apply. The follow-up GET is just `loadBanks()`; do not repeat its code.
4. connect and sync do nothing while the in-flight ref is set; they set it before `await send(...)` and clear it after. cancel just calls send.
5. One `apply(result, requestNumber, post)` function: ignore if requestNumber <= appliedRef.current; "locked": onLockedRef.current() (no more requests); else set appliedRef, clearTimer, and: ok: as in 2, and if result.banks.status !== "idle" schedule loadBanks after BANKS_POLL_MS; error on GET: setLoadProblem and schedule loadBanks after BANKS_POLL_MS; error on POST: setActionProblem then loadBanks().
6. In the effect on [token]: new AbortController, reset appliedRef and the in-flight ref, set both problems to null, loadBanks(); cleanup clears the timer and aborts.
7. Delete `applyResult`, `applyOk`, `applyError`, `applyLocked` and all the reasoning comments. Keep comments short and factual.

## Context

requestBanks(token, path, post, signal): Promise<BankResult>; BankResult, BankControls and BANKS_POLL_MS are declared above in the file.

## Tests

packages/web/src/banks.test.tsx

## Constraints

Do NOT read any file; call write_function for each marker straight away. Only the imports already in the file. No new module-level functions (local functions inside a body are fine). Strict TypeScript.
