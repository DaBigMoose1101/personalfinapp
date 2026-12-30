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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END use-email
