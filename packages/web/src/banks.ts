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
