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
  if (account.provider === "icloud") {
    const idx = account.address.indexOf("@");
    return idx === -1 ? account.address : account.address.slice(0, idx);
  }
  return account.address;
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
  const map = new Map<string, { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; onAbort: () => void }> }>();

  function getOrCreate(key: string) {
    let entry = map.get(key);
    if (!entry) {
      entry = { count: 0, queue: [] };
      map.set(key, entry);
    }
    return entry;
  }

  function makeRelease(entry: { count: number; queue: Array<{ resolve: (release: () => void) => void; reject: (e: unknown) => void; signal: AbortSignal; onAbort: () => void }> }): () => void {
    let done = false;
    return () => {
      if (done) return;
      done = true;
      while (entry.queue.length > 0) {
        const waiter = entry.queue.shift()!;
        waiter.signal.removeEventListener("abort", waiter.onAbort);
        waiter.resolve(makeRelease(entry));
        return;
      }
      entry.count--;
    };
  }

  return {
    async acquire(key: string, signal: AbortSignal): Promise<() => void> {
      const entry = getOrCreate(key);

      if (signal.aborted) {
        throw new Error("aborted");
      }

      if (entry.count < max) {
        entry.count++;
        return makeRelease(entry);
      }

      return new Promise<() => void>((resolve, reject) => {
        const onAbort = () => {
          const idx = entry.queue.findIndex(w => w.signal === signal);
          if (idx !== -1) {
            entry.queue.splice(idx, 1);
          }
          reject(new Error("aborted"));
        };
        signal.addEventListener("abort", onAbort);
        const waiter = {
          resolve: (release: () => void) => {
            signal.removeEventListener("abort", onAbort);
            resolve(release);
          },
          reject,
          signal,
          onAbort,
        };
        entry.queue.push(waiter);
      });
    },
  };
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
  const criteria: Record<string, unknown> = {};

  if (query.text) criteria.text = query.text;
  if (query.sender) criteria.from = query.sender;
  if (query.from) criteria.since = new Date(`${query.from}T00:00:00.000Z`);
  if (query.to) {
    const toDate = new Date(`${query.to}T00:00:00.000Z`);
    toDate.setUTCDate(toDate.getUTCDate() + 1);
    criteria.before = toDate;
  }

  if (Object.keys(criteria).length === 0) return { all: true };
  return criteria;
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
  // messageId
  const messageId = `${uidValidity}-${message.uid}`;

  // receivedAt
  let receivedAt: string;
  if (message.internalDate) {
    try {
      const d = new Date(message.internalDate);
      if (isNaN(d.getTime())) {
        receivedAt = new Date(0).toISOString();
      } else {
        receivedAt = d.toISOString();
      }
    } catch {
      receivedAt = new Date(0).toISOString();
    }
  } else {
    receivedAt = new Date(0).toISOString();
  }

  // attachments
  const attachments = message.bodyStructure ? planBody(message.bodyStructure).attachments : 0;

  // senderName, senderAddress, subject
  let senderName = "";
  let senderAddress = "";
  let subject = "";

  if (message.envelope?.from?.[0]) {
    const from0 = message.envelope.from[0];
    if (typeof from0.name === "string") senderName = from0.name;
    if (typeof from0.address === "string") senderAddress = from0.address;
  }
  if (typeof message.envelope?.subject === "string") {
    subject = message.envelope.subject;
  }

  return { messageId, receivedAt, attachments, senderName, senderAddress, subject };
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
  const validityStr = String(client.mailbox ? client.mailbox.uidValidity : "");
  const uidsResult = await client.search(searchCriteria(query), { uid: true });
  if (!Array.isArray(uidsResult)) {
    throw new EmailError(UNREACHABLE_MESSAGE, 502);
  }

  const total = uidsResult.length;
  const sorted = [...uidsResult].sort((a, b) => b - a);
  const page = sorted.slice(query.offset, query.offset + query.limit);

  if (page.length === 0) {
    return { total, messages: [] };
  }

  const rows = await client.fetchAll(page.join(","), { uid: true, envelope: true, internalDate: true, bodyStructure: true }, { uid: true });

  // Build a set of uids in the page for quick lookup
  const pageUidSet = new Set(page);

  // Filter rows to only those whose uid is in the page, then sort newest first
  const validRows = rows.filter((row) => pageUidSet.has(row.uid));
  validRows.sort((a, b) => b.uid - a.uid);

  const summaries = validRows.map((row) => toSummary(row, validityStr));

  return { total, messages: summaries };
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
  const validityStr = String(client.mailbox ? client.mailbox.uidValidity : "");
  // Parse messageId
  const dashIdx = messageId.lastIndexOf("-");
  if (dashIdx === -1) {
    throw new EmailError(GONE_MESSAGE, 400);
  }
  const validity = messageId.slice(0, dashIdx);
  const uidStr = messageId.slice(dashIdx + 1);
  const uid = Number(uidStr);

  // Validate validity
  if (validity !== validityStr) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Validate uid: must be integer from 1 to 4294967295
  if (!Number.isInteger(uid) || uid < 1 || uid > 4294967295) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Fetch the message with envelope, bodyStructure, etc.
  const message = await client.fetchOne(String(uid), {
    uid: true,
    envelope: true,
    internalDate: true,
    bodyStructure: true,
  }, { uid: true });

  if (!message || message.uid !== uid) {
    throw new EmailError(GONE_MESSAGE, 400);
  }

  // Plan the body
  const plan = message.bodyStructure ? planBody(message.bodyStructure) : { parts: [], attachments: 0, cut: false };

  // Fetch planned parts with shared budget
  let budget = MAX_BODY_BYTES;
  let cut = plan.cut;
  const texts: string[] = [];

  async function fetchText(part: PlannedPart): Promise<string> {
    if (budget <= 0) {
      cut = true;
      return "";
    }

    const section = part.section.toLowerCase();
    const result = await client.fetchOne(String(uid), {
      bodyParts: [{ key: section, start: 0, maxLength: budget + 1 }],
    }, { uid: true });

    if (result === false) {
      throw new EmailError(GONE_MESSAGE, 400);
    }

    const bytes = result.bodyParts?.get(section) ?? Buffer.from([]);
    const kept = bytes.length > budget ? budget : bytes.length;
    budget -= kept;
    if (bytes.length > budget + kept) {
      cut = true;
    }

    const text = decodeBytes(bytes.subarray(0, kept), part.encoding, part.charset);

    if (part.html) {
      const result = htmlToPlain(text);
      if (result.cut) cut = true;
      return result.text;
    }

    return text;
  }

  for (const part of plan.parts) {
    let text = await fetchText(part);

    // If HTML part's text is empty after trim and has a fallback, fetch the fallback
    if (part.html && text.trim() === "" && part.fallback) {
      text = await fetchText(part.fallback);
    }

    if (text) {
      texts.push(text);
    }
  }

  const body = texts.join("\n\n");

  return {
    ...toSummary(message, validity),
    body,
    cut,
  };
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
  const deadline = AbortSignal.timeout(DEADLINE_MS);
  const stop = AbortSignal.any([signal, deadline]);

  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () => reject(new Error("aborted"));
    stop.addEventListener("abort", onAbort);
  });
  aborted.catch(() => {});

  let release: (() => void) | undefined;
  let client: ImapFlow | undefined;

  try {
    release = await slots.acquire(account.id, stop);
    client = new ImapFlow({
      host: endpoint.host,
      port: endpoint.port,
      secure: true,
      auth: { user: imapUser(account), pass: account.password },
      tls: { minVersion: "TLSv1.2", rejectUnauthorized: true, ...(endpoint.ca ? { ca: endpoint.ca } : {}) },
      logger: false,
      emitLogs: false,
      disableAutoIdle: true,
      disableCompression: true,
      disableAutoEnable: true,
    });
    client.on("error", () => {});

    const steps = (async () => {
      const c = client;
      await c.connect();
      c.capabilities.delete("WITHIN");
      await c.mailboxOpen("INBOX", { readOnly: true });
      const result = await work(c);
      try {
        await c.logout();
      } catch {
        /* logout failure does not fail the operation */
      }
      return result;
    })();
    steps.catch(() => {});

    return await Promise.race([steps, aborted]);
  } catch (error) {
    if (deadline.aborted) {
      throw new EmailError(TOO_SLOW_MESSAGE, 502);
    } else if (signal.aborted) {
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    } else if (error instanceof EmailError) {
      throw error;
    } else if ((error as { authenticationFailed?: boolean }).authenticationFailed === true) {
      throw new EmailError(REFUSED_MESSAGE, 502);
    } else {
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    }
  } finally {
    client?.close();
    release?.();
    if (onAbort) {
      stop.removeEventListener("abort", onAbort);
    }
  }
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
  const slots = createSlots(MAX_CONNECTIONS);

  return {
    async check(account: MailAccount, signal: AbortSignal): Promise<void> {
      await withInbox(slots, endpoints[account.provider], account, signal, async () => {});
    },
    async search(account: MailAccount, query: MailQuery, signal: AbortSignal): Promise<MailPage> {
      return withInbox(slots, endpoints[account.provider], account, signal, async (client) => searchInbox(client, query));
    },
    async read(account: MailAccount, messageId: string, signal: AbortSignal): Promise<MailBody> {
      return withInbox(slots, endpoints[account.provider], account, signal, async (client) => readMessage(client, messageId));
    },
  };
}
// FACTORY:END create-imap-source
