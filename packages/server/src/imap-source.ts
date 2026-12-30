// Mail over IMAP, read-only: EXAMINE and BODY.PEEK. One connection per operation.
import type { EmailProviderId } from "@finapp/shared/email";
import { ImapFlow, type FetchMessageObject, type SearchObject } from "imapflow";
import {
  EmailError,
  GONE_MESSAGE,
  REFUSED_MESSAGE,
  TOO_SLOW_MESSAGE,
  UNREACHABLE_MESSAGE,
  type MailAccount,
  type MailBody,
  type MailPage,
  type MailQuery,
  type MailSource,
  type MailSummary,
} from "./mail-source.ts";
import { decodeBytes, htmlToPlain, MAX_BODY_BYTES, planBody, type MimeNode, type PlannedPart } from "./mime-text.ts";

export type ImapEndpoint = { host: string; port: number; ca?: string };
export type ImapEndpoints = Record<EmailProviderId, ImapEndpoint>;

/** The only hosts the app ever signs in to. Port 993 is TLS from the first byte. */
export const PROVIDER_ENDPOINTS: ImapEndpoints = {
  gmail: { host: "imap.gmail.com", port: 993 },
  icloud: { host: "imap.mail.me.com", port: 993 },
  yahoo: { host: "imap.mail.yahoo.com", port: 993 },
  fastmail: { host: "imap.fastmail.com", port: 993 },
};

/** Less than the 10 seconds the MCP client waits. Includes waiting for a free connection. */
export const DEADLINE_MS = 8000;
export const MAX_CONNECTIONS = 3;

// FACTORY:BEGIN imap-user
/**
 * The IMAP user name: the full address, except for iCloud, where it is the part before the "@"
 * (Apple's documented form).
 */
export function imapUser(account: MailAccount): string {
  throw new Error("not implemented");
}
// FACTORY:END imap-user

// FACTORY:BEGIN create-slots
/**
 * A limit of `max` holders per key. acquire(key, signal) resolves to a release function as soon
 * as fewer than `max` holders of that key exist, waiting in arrival order otherwise. Different
 * keys don't wait for each other. Calling a release more than once does nothing more. When
 * `signal` is or becomes aborted before a slot is given, acquire rejects (with any Error) and
 * that waiter is removed, taking no slot. Releasing gives the slot straight to the oldest
 * waiter of that key.
 */
export function createSlots(max: number): { acquire(key: string, signal: AbortSignal): Promise<() => void> } {
  throw new Error("not implemented");
}
// FACTORY:END create-slots

// FACTORY:BEGIN search-criteria
/**
 * The imapflow search for a query; the criteria are combined with AND by IMAP:
 * text -> { text }, sender -> { from: sender }, from -> { since: new Date(`${from}T00:00:00.000Z`) },
 * to -> { before: the day AFTER `to` at 00:00:00.000Z }. With none of them: { all: true }.
 * limit and offset are not part of it.
 */
export function searchCriteria(query: MailQuery): SearchObject {
  throw new Error("not implemented");
}
// FACTORY:END search-criteria

// FACTORY:BEGIN to-summary
/**
 * One fetched message (uid, envelope, internalDate, bodyStructure) as a MailSummary:
 * messageId `${uidValidity}-${message.uid}`; receivedAt is internalDate (a Date or a string) as
 * toISOString(), or new Date(0).toISOString() when missing or invalid; attachments is
 * planBody(bodyStructure).attachments, or 0 without a structure; senderName and senderAddress
 * come from envelope.from[0] (name, address) and subject from envelope.subject, each "" when
 * missing or not a string. Never throws for missing fields.
 */
export function toSummary(message: FetchMessageObject, uidValidity: string): MailSummary {
  throw new Error("not implemented");
}
// FACTORY:END to-summary

// FACTORY:BEGIN search-inbox
/**
 * The search, on a client whose INBOX is already open read-only.
 * uids = await client.search(searchCriteria(query), { uid: true }). If that is not an array (the
 * server refused), throw new EmailError(UNREACHABLE_MESSAGE, 502). total = uids.length; sort
 * descending (newest first) and take slice(offset, offset + limit). An empty page: no fetch,
 * { total, messages: [] }. Else rows = await client.fetchAll(page.join(","), { uid: true,
 * envelope: true, internalDate: true, bodyStructure: true }, { uid: true }). Return the
 * summaries (toSummary with String(client.mailbox.uidValidity)) of the rows whose uid is in the
 * page, newest (largest uid) first. Fetch nothing else.
 */
export async function searchInbox(client: ImapFlow, query: MailQuery): Promise<MailPage> {
  throw new Error("not implemented");
}
// FACTORY:END search-inbox

// FACTORY:BEGIN read-message
/**
 * One message, on a client whose INBOX is already open read-only.
 * messageId is "<validity>-<uid>". Throw new EmailError(GONE_MESSAGE, 400) when validity is not
 * String(client.mailbox.uidValidity), when uid is not from 1 to 4294967295, or when
 * await client.fetchOne(String(uid), { uid: true, envelope: true, internalDate: true,
 * bodyStructure: true }, { uid: true }) gives false/undefined or a message with another uid.
 *
 * plan = planBody(bodyStructure) (no structure: no parts). Fetch the planned parts one at a time,
 * in order, with a budget that starts at MAX_BODY_BYTES encoded bytes for the whole message.
 * Fetching a part: if the budget is 0, set cut and skip it. Else
 * client.fetchOne(String(uid), { bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }] },
 * { uid: true }); the bytes are result.bodyParts.get(section.toLowerCase()) (nothing: empty; a
 * false result: GONE). If there are more bytes than the budget, keep budget bytes and set cut.
 * Subtract what was kept. Text = decodeBytes(bytes, encoding, charset); for an HTML part use
 * htmlToPlain(text) (its cut sets cut). When an HTML part's text is empty (after trim) and it
 * has a fallback, fetch the fallback the same way and use its text.
 *
 * body is the non-empty texts joined with "\n\n" ("" if none). cut is also plan.cut. Returns
 * { ...toSummary(message, validity), body, cut }. Fetches nothing but planned parts and their
 * fallbacks: never an attachment, never the whole message.
 */
export async function readMessage(client: ImapFlow, messageId: string): Promise<MailBody> {
  throw new Error("not implemented");
}
// FACTORY:END read-message

// FACTORY:BEGIN with-inbox
/**
 * Runs `work` on a signed-in connection with INBOX open read-only, and always closes it.
 *
 * deadline = AbortSignal.timeout(DEADLINE_MS), made first; stop = AbortSignal.any([signal,
 * deadline]). Wait for a slot: release = await slots.acquire(account.id, stop). Then
 * client = new ImapFlow({ host: endpoint.host, port: endpoint.port, secure: true,
 *   auth: { user: imapUser(account), pass: account.password },
 *   tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ...(endpoint.ca ? { ca: endpoint.ca } : {}) },
 *   logger: false, emitLogs: false, disableAutoIdle: true, disableCompression: true,
 *   disableAutoEnable: true })
 * and at once client.on("error", () => {}) so an error event can never crash the app.
 * The steps: await client.connect(); client.capabilities.delete("WITHIN") (so dates are
 * searched as SINCE and BEFORE); await client.mailboxOpen("INBOX", { readOnly: true });
 * result = await work(client); try { await client.logout() } catch {} (a failed goodbye does not
 * fail the operation). All of these steps race against `stop` aborting (if stop is already
 * aborted, do not start), so a silent server can't hold the call: on abort, reject at once.
 * Finally, in every case: client.close() (destroys the socket), release the slot, and remove
 * the abort listener. No unhandled rejection from the losing promise.
 *
 * Rejects only with a new EmailError (never with the caught error or a cause, which can contain
 * the password):
 * - deadline.aborted: (TOO_SLOW_MESSAGE, 502);
 * - else signal.aborted: (UNREACHABLE_MESSAGE, 502);
 * - else an EmailError thrown by work: that one;
 * - else error.authenticationFailed === true: (REFUSED_MESSAGE, 502);
 * - else (UNREACHABLE_MESSAGE, 502).
 */
export async function withInbox<T>(
  slots: ReturnType<typeof createSlots>,
  endpoint: ImapEndpoint,
  account: MailAccount,
  signal: AbortSignal,
  work: (client: ImapFlow) => Promise<T>,
): Promise<T> {
  throw new Error("not implemented");
}
// FACTORY:END with-inbox

// FACTORY:BEGIN create-imap-source
/**
 * The MailSource over IMAP. `endpoints` exists for tests only. One createSlots(MAX_CONNECTIONS)
 * per source. Each method uses withInbox(slots, endpoints[account.provider], account, signal,
 * work): check's work does nothing; search's is searchInbox(client, query); read's is
 * readMessage(client, messageId).
 */
export function createImapSource(endpoints: ImapEndpoints = PROVIDER_ENDPOINTS): MailSource {
  throw new Error("not implemented");
}
// FACTORY:END create-imap-source
