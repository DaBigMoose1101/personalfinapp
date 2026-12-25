// The Banks section's requests and state.
import type { BankState } from "@finapp/shared/banks";
import { useEffect, useRef, useState } from "react";
import { NOT_RUNNING } from "./load.ts";

/** The pause between checks while the app is working on the banks, and before a retry. */
export const BANKS_POLL_MS = 2000;

export type BankResult =
  | { status: "ok"; banks: BankState }
  | { status: "locked" }
  | { status: "error"; message: string };

export type BankControls = {
  banks: BankState | null;
  problem: string | null;
  connect(): void;
  cancel(): void;
  sync(): void;
  signIn(bankId: string): void;
};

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
  try {
    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
    if (post) {
      init.method = "POST";
      init.headers = { ...init.headers, "Content-Type": "application/json" };
      init.body = body;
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
// FACTORY:END use-revision-reload

/**
 * A React hook modeled on useChat in chat.ts. signIn(bankId) POSTs "/api/banks/sign-in" with
 * { bankId }, guarded like connect. When `revision` (from the overview) changes after the first
 * render, GET "/api/banks" once, unless an action's POST is in flight. In an effect on [token] it
 * loads GET "/api/banks" once with requestBanks. Then:
 * - an "ok" reply sets banks; if banks.status isn't "idle", GET "/api/banks" again BANKS_POLL_MS
 *   later (setTimeout, never setInterval); if "idle", no more requests;
 * - "locked": onLocked(), and no more requests;
 * - a failed GET: show its message and GET again BANKS_POLL_MS later (banks is kept); the next
 *   successful reply clears that message;
 * - a failed POST (connect, cancel, sync, signIn): show its message, and GET "/api/banks" once at once to
 *   learn the current state; that message stays until the user's next action is sent (a successful
 *   GET does not clear it).
 * problem is the action's message if there is one, else the GET's, else null. Keep the two apart.
 * connect(), cancel() and sync() POST "/api/banks/connect", "/cancel" and "/sync" with "{}"; each
 * clears the action message when it is sent. While one action is in flight, further connect, sync
 * or signIn calls do nothing; cancel is always sent. Use one request counter, numbered before sending, and
 * ignore a reply older than one already applied. At most one timer is pending: starting a request
 * clears it. After every await, if the signal is aborted, do nothing at all. Unmounting (or a new
 * token) clears the timer and aborts all requests with one AbortController. Keep onLocked in a ref
 * so a new callback restarts nothing. Call every function through refs or define it so that timers
 * never use stale state.
 */
export function useBanks(token: string, onLocked: () => void, revision?: number): BankControls {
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
  /** How many action POSTs are on their way. */
  const postsInFlightRef = useRef(0);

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

  // FACTORY:BEGIN banks-send
  /**
   * Sends one action: setActionProblem(null); requestNumber = ++requestNumberRef.current;
   * clearTimer(); signal = abortControllerRef.current?.signal, return if none. Then
   * postsInFlightRef.current++, result = await requestBanks(token, path, true, signal, body),
   * postsInFlightRef.current-- (before any return). If signal.aborted, do nothing more; else
   * apply(result, requestNumber, true). An undefined `body` means requestBanks' default "{}".
   */
  async function send(path: string, body?: string): Promise<void> {
    setActionProblem(null);
    const requestNumber = ++requestNumberRef.current;
    clearTimer();
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    postsInFlightRef.current++;
    const result = await requestBanks(token, path, true, signal, body);
    postsInFlightRef.current--;
    if (signal.aborted) return;
    apply(result, requestNumber, true);
  }
  // FACTORY:END banks-send

  // FACTORY:BEGIN reload-unless-posting
  /**
   * Calls loadBanks() unless an action's POST is in flight (postsInFlightRef.current > 0): that
   * reply brings the state, and a newer GET would make its error be ignored.
   */
  function reloadUnlessPosting(): void {
    if (postsInFlightRef.current > 0) return;
    loadBanks();
  }
  // FACTORY:END reload-unless-posting

  useRevisionReload(revision, reloadUnlessPosting);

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

  // FACTORY:BEGIN banks-sign-in
  /**
   * Guarded exactly like connect: does nothing without a token or while connectSyncInFlightRef is
   * true. Else sets it, awaits send("/api/banks/sign-in", JSON.stringify({ bankId })), clears it.
   */
  async function signIn(bankId: string): Promise<void> {
    if (!token || connectSyncInFlightRef.current) return;
    connectSyncInFlightRef.current = true;
    await send("/api/banks/sign-in", JSON.stringify({ bankId }));
    connectSyncInFlightRef.current = false;
  }
  // FACTORY:END banks-sign-in

  return { banks, problem: actionProblem ?? loadProblem, connect, cancel, sync, signIn };
}
