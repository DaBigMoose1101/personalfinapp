// The Email section's requests and state. Nothing here is ever stored in the browser.
import type { EmailProviderId, EmailState } from "@finapp/shared/email";
import { useEffect, useRef, useState } from "react";
import { NOT_RUNNING } from "./load.ts";

/** The pause between checks while the app is checking the inboxes, and before a retry. */
export const EMAIL_POLL_MS = 2000;

export type EmailResult =
  | { status: "ok"; email: EmailState }
  | { status: "locked" }
  | { status: "error"; message: string };

export type ConnectFields = { provider: EmailProviderId; address: string; password: string };

export type EmailControls = {
  email: EmailState | null;
  problem: string | null;
  /** True while an action is on its way. */
  busy: boolean;
  /** Resolves true when the inbox was connected. */
  connect(fields: ConnectFields): Promise<boolean>;
  check(): void;
  remove(inboxId: string): void;
};

// FACTORY:BEGIN request-email
/**
 * One email request. Without `body`: fetch(path, { signal, headers: { Authorization:
 * "Bearer <token>" } }). With `body` (a string): also method "POST" and "Content-Type":
 * "application/json". Status 200: { status: "ok", email: the reply's JSON }; 401: { status:
 * "locked" }; any other status: { status: "error", message: the reply's text }; fetch or reading
 * the reply failing (also when aborted): { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function requestEmail(token: string, path: string, signal: AbortSignal, body?: string): Promise<EmailResult> {
  try {
    const init: RequestInit = { signal, headers: { Authorization: `Bearer ${token}` } };
    if (body !== undefined) {
      init.method = "POST";
      init.headers = { ...init.headers, "Content-Type": "application/json" };
      init.body = body;
    }
    const response = await fetch(path, init);
    if (response.status === 200) {
      const email: EmailState = await response.json();
      return { status: "ok", email };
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
// FACTORY:END request-email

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
  const [actionProblem, setActionProblem] = useState<string | null>(null);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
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

  const apply = (result: EmailResult, requestNumber: number, isPost: boolean) => {
    if (requestNumber <= appliedRequestNumberRef.current) return;
    clearTimer();
    appliedRequestNumberRef.current = requestNumber;

    if (result.status === "locked") {
      onLockedRef.current();
      return;
    }

    if (result.status === "ok") {
      setEmail(result.email);
      setLoadProblem(null);
      if (result.email.checking) {
        timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);
      }
    } else if (result.status === "error") {
      if (isPost) {
        setActionProblem(result.message);
        loadEmail();
      } else {
        setLoadProblem(result.message);
        timerRef.current = setTimeout(() => loadEmail(), EMAIL_POLL_MS);
      }
    }
  };

  const loadEmail = () => {
    clearTimer();
    const requestNumber = ++requestNumberRef.current;
    const signal = abortControllerRef.current?.signal;
    if (!signal) return;

    requestEmail(token, "/api/email", signal).then((result) => {
      if (signal.aborted) return;
      apply(result, requestNumber, false);
    });
  };

  async function sendAction(path: string, body?: string): Promise<boolean> {
    setBusy(true);
    setActionProblem(null);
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
    apply(result, requestNumber, true);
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
    setActionProblem(null);
    setLoadProblem(null);

    loadEmail();

    return () => {
      clearTimer();
      abortController.abort();
    };
  }, [token]);

  return { email, problem: actionProblem ?? loadProblem, busy, connect, check, remove };
}
// FACTORY:END use-email
