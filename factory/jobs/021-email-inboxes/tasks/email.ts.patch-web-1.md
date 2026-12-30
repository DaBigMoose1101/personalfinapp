target: packages/web/src/email.ts
markers: use-email

## Current code

```ts
// FACTORY:BEGIN use-email
/**
 * A React hook modeled on useBanks in banks.ts.
 * - On [token], and once more each time `revision` changes after the first render (not while an
 *   action is in flight): GET "/api/email".
 * - An "ok" reply sets email; while email.checking is true, GET again EMAIL_POLL_MS later
 *   (setTimeout, at most one timer pending), else no more requests.
 * - "locked": onLocked(), no more requests.
 * - A failed GET: problem is its message, and GET again EMAIL_POLL_MS later (email is kept); the
 *   next good reply clears it.
 * - A failed action: problem is its message, then GET "/api/email" once; the message stays until
 *   the next action is sent.
 * - connect(fields) POSTs "/api/email/connect" with JSON.stringify(fields), check() POSTs
 *   "/api/email/check" with "{}", remove(inboxId) POSTs "/api/email/remove" with
 *   JSON.stringify({ inboxId }). Only one action at a time: while one is in flight the others do
 *   nothing (connect resolves false) and `busy` is true. connect resolves true only for "ok".
 * Ignore a reply older than one already applied (number the requests). After an await, do
 * nothing if the signal is aborted (connect then resolves false). Unmounting or a new token
 * clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref.
 * The password is only ever in the request body: never in state, a ref, storage or a log.
 */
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

  async function sendAction(path: string, body?: string): Promise<boolean> {
    setBusy(true);
    setProblem(null);
    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const signal = abortControllerRef.current?.signal;
    if (!signal) {
      setBusy(false);
      return false;
    }

    actionInFlightRef.current = true;
    const result = await requestEmail(token, path, signal, body);
    actionInFlightRef.current = false;
    setBusy(false);
    if (signal.aborted) return false;
    apply(result, requestNumber);
    return result.status === "ok";
  }

  const connect = async (fields: ConnectFields): Promise<boolean> => {
    if (actionInFlightRef.current) return false;
    return sendAction("/api/email/connect", JSON.stringify(fields));
  };

  const check = async () => {
    if (actionInFlightRef.current) return;
    await sendAction("/api/email/check", "{}");
  };

  const remove = async (inboxId: string) => {
    if (actionInFlightRef.current) return;
    await sendAction("/api/email/remove", JSON.stringify({ inboxId }));
  };

  const reloadUnlessPosting = () => {
    if (actionInFlightRef.current) return;
    loadEmail();
  };

  const lastRevisionRef = useRef(revision);

  useEffect(() => {
    const last = lastRevisionRef.current;
    lastRevisionRef.current = revision;

    if (last === undefined) return;
    if (revision === undefined) return;
    if (revision === last) return;

    reloadUnlessPosting();
  }, [revision]);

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
    actionInFlightRef.current = false;
    setProblem(null);

    loadEmail();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  return { email, problem, busy, connect, check, remove };
}
// FACTORY:END use-email
```

## Failures, diagnosis and fixes
```
"runs one action at a time and keeps its error": after a failed POST, expected problem to be the POST's message and one extra GET "/api/email" at once; got no GET
```
1. Keep two states, actionProblem and loadProblem; return problem: actionProblem ?? loadProblem.
2. apply takes a third argument isPost. On "error": if isPost, setActionProblem(message) and call loadEmail() at once; else setLoadProblem(message) and set the retry timer. A good reply clears only loadProblem, never actionProblem.
3. sendAction clears actionProblem when it is sent; a new token clears both.
4. Set actionInFlightRef.current = true before anything can yield; it already is synchronous, keep it so.

## Context


## Tests
packages/web/src/email.test.tsx: describe useEmail. packages/web/src/banks.ts (useBanks) does exactly this split.

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
