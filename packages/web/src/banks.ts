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
};

// FACTORY:BEGIN request-banks
/**
 * One bank request. With `post` false: fetch(path, { signal, headers: { Authorization:
 * "Bearer <token>" } }). With `post` true also method "POST", "Content-Type": "application/json"
 * and body "{}". Resolves to: status 200: { status: "ok", banks: the reply's JSON }; 401:
 * { status: "locked" }; any other status: { status: "error", message: the reply's text }; fetch or
 * reading the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never
 * rejects.
 */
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
// FACTORY:END request-banks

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
// FACTORY:END use-banks
