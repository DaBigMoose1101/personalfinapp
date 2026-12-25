target: packages/web/src/banks.ts
markers: request-banks, use-revision-reload, banks-send, reload-unless-posting, banks-sign-in

## Functions
```ts
// FACTORY:BEGIN request-banks
/**
 * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
 * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
 * and `body` as the body. Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
 * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
 * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
 * rejects.
 */
export async function requestBanks(
  token: string,
  path: string,
  post: boolean,
  signal: AbortSignal,
  body: string = "{}",
): Promise<BankResult> {
  throw new Error("not implemented");
}
// FACTORY:END request-banks

// FACTORY:BEGIN use-revision-reload
/**
 * A React hook: calls onChange() once, in an effect, each time `revision` differs from the value of
 * the previous render. Never on the first render, and not on a re-render with the same value. Use a
 * ref holding the last seen revision (start it with the first render's value) and a useEffect on
 * [revision] that compares, stores and calls. The onChange of the current render is the one called.
 * An undefined revision that stays undefined never calls it.
 */
function useRevisionReload(revision: number | undefined, onChange: () => void): void {
  throw new Error("not implemented");
}
// FACTORY:END use-revision-reload

  // FACTORY:BEGIN banks-send
  /**
   * Sends one action: setActionProblem(null); requestNumber = ++requestNumberRef.current;
   * clearTimer(); signal = abortControllerRef.current?.signal, return if none. Then
   * postsInFlightRef.current++, result = await requestBanks(token, path, true, signal, body),
   * postsInFlightRef.current-- (before any return). If signal.aborted, do nothing more; else
   * apply(result, requestNumber, true). An undefined `body` means requestBanks' default "{}".
   */
  async function send(path: string, body?: string): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-send

  // FACTORY:BEGIN reload-unless-posting
  /**
   * Calls loadBanks() unless an action's POST is in flight (postsInFlightRef.current > 0): that
   * reply brings the state, and a newer GET would make its error be ignored.
   */
  function reloadUnlessPosting(): void {
    throw new Error("not implemented");
  }
  // FACTORY:END reload-unless-posting

  // FACTORY:BEGIN banks-sign-in
  /**
   * Guarded exactly like connect: does nothing without a token or while connectSyncInFlightRef is
   * true. Else sets it, awaits send("/api/banks/sign-in", JSON.stringify({ bankId })), clears it.
   */
  async function signIn(bankId: string): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-sign-in
```

## Context
Code before this change. requestBanks:
```ts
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
Inside useBanks, `send`, `connect`:
```ts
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

  const connect = async () => {
    if (!token || connectSyncInFlightRef.current) return;
    connectSyncInFlightRef.current = true;
    await send("/api/banks/connect");
    connectSyncInFlightRef.current = false;
  };

```
`banks-send`, `reload-unless-posting` and `banks-sign-in` are nested inside `useBanks`, so they use its refs, `setActionProblem`, `clearTimer`, `apply`, `loadBanks` and `token`. `useEffect`, `useRef` are imported. `postsInFlightRef` already exists.

## Tests
packages/web/src/banks.test.tsx, describe "requestBanks", "useBanks", "signing in again", "a new revision".

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.

