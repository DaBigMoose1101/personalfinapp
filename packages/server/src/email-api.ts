// The email routes' work, apart from HTTP.
import {
  chatEmptyInput,
  connectInboxInput,
  emailInboxesInput,
  inboxIdInput,
  readEmailInput,
  searchEmailInput,
} from "@finapp/shared/agent-inputs";
import { cleanEmailLine, cleanEmailText } from "@finapp/shared/email-text";
import type { EmailState, InboxStatus } from "@finapp/shared/email";
import type { Receipt } from "@finapp/shared/schemas";
import { parseQuery } from "./agent-api.ts";
import type { Email } from "./email.ts";
import { EmailError, type MailBody, type MailPage } from "./mail-source.ts";
import { DataFileError, readDataFile, RECEIPTS_FILE } from "./storage.ts";

export type EmailReply = { status: 200 | 400 | 404 | 409 | 500 | 502; body: string };

/** The dashboard's email routes and the one method each accepts (GET includes HEAD). */
export const EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  ["/api/email", "GET"],
  ["/api/email/connect", "POST"],
  ["/api/email/check", "POST"],
  ["/api/email/remove", "POST"],
]);

/** The agent's email routes. All are reads. */
export const AGENT_EMAIL_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  ["/api/agent/email-inboxes", "GET"],
  ["/api/agent/search-email", "GET"],
  ["/api/agent/read-email", "GET"],
]);

export const MAX_BODY_CHARS = 20_000;

export type EmailInboxesReport = {
  sample: boolean;
  setup: string | null;
  inboxes: { inboxId: string; name: string; status: InboxStatus; checkedAt: string | null }[];
};

type Untrusted = { senderName: string; senderAddress: string; subject: string };
export type SearchEmailReport = {
  total: number;
  nextOffset: number | null;
  messages: { messageId: string; receivedAt: string; attachments: number; untrusted: Untrusted }[];
};
/** SearchEmailReport as the agent gets it: each message says whether it was already submitted. */
export type MarkedSearchReport = Omit<SearchEmailReport, "messages"> & {
  messages: (SearchEmailReport["messages"][number] & { submitted: boolean })[];
};
export type ReadEmailReport = {
  messageId: string;
  receivedAt: string;
  attachments: number;
  truncated: boolean;
  untrusted: Untrusted & { body: string };
};

/**
 * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,
 * checkedAt }] }. Never an address, provider or password, and no other key.
 */
export function emailInboxesReport(state: EmailState): EmailInboxesReport {
  return {
    sample: state.sample,
    setup: state.setup,
    inboxes: state.inboxes.map((inbox) => ({
      inboxId: inbox.id,
      name: inbox.name,
      status: inbox.status,
      checkedAt: inbox.checkedAt,
    })),
  };
}

/**
 * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
 * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
 * and the page is not empty, else null. senderName, senderAddress and subject go through
 * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
 * body) are never copied.
 */
export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
  const messages = page.messages.map((msg) => ({
    messageId: msg.messageId,
    receivedAt: msg.receivedAt,
    attachments: msg.attachments,
    untrusted: {
      senderName: cleanEmailLine(msg.senderName),
      senderAddress: cleanEmailLine(msg.senderAddress),
      subject: cleanEmailLine(msg.subject),
    },
  }));

  const nextOffset =
    page.messages.length > 0 && offset + page.messages.length < page.total
      ? offset + page.messages.length
      : null;

  return {
    total: page.total,
    nextOffset,
    messages,
  };
}

/**
 * The cleaned message, with exactly the keys of ReadEmailReport. body is
 * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's
 * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts
 * appear only inside `untrusted`.
 */
export function readEmailReport(message: MailBody): ReadEmailReport {
  const cleaned = cleanEmailText(message.body, MAX_BODY_CHARS);

  return {
    messageId: message.messageId,
    receivedAt: message.receivedAt,
    attachments: message.attachments,
    truncated: message.cut || cleaned.truncated,
    untrusted: {
      senderName: cleanEmailLine(message.senderName),
      senderAddress: cleanEmailLine(message.senderAddress),
      subject: cleanEmailLine(message.subject),
      body: cleaned.text,
    },
  };
}

// FACTORY:BEGIN mark-submitted
/**
 * `report` with `submitted` added to each message: true if some receipt (any status) has this
 * inboxId AND that messageId. Everything else is unchanged; inputs are not mutated.
 */
export function markSubmitted(report: SearchEmailReport, inboxId: string, receipts: Receipt[]): MarkedSearchReport {
  const submitted = new Set<string>();
  for (const receipt of receipts) {
    if (receipt.inboxId === inboxId) {
      submitted.add(receipt.messageId);
    }
  }

  return {
    total: report.total,
    nextOffset: report.nextOffset,
    messages: report.messages.map((msg) => ({
      ...msg,
      submitted: submitted.has(msg.messageId),
    })),
  };
}
// FACTORY:END mark-submitted

/**
 * Answers one of EMAIL_ROUTES whose method and token have been checked. A 200 body is
 * JSON.stringify of the EmailState.
 * - "/api/email": email.state() (`text` is ignored).
 * - POST routes: JSON.parse(text) fails: 400 "Invalid input". Then safeParse with
 *   connectInboxInput ("/connect"), chatEmptyInput ("/check", only {}), inboxIdInput
 *   ("/remove"). Failure: 400 `Invalid input: <path of the first issue joined with ".">`, or
 *   "Invalid input" when the path is empty. NEVER any value, unknown key or zod message (the
 *   body holds a password).
 *   Then await email.connect(data) / email.check() / await email.remove(data.inboxId).
 * - an EmailError: its status, and its message as the body. Other errors are not caught.
 * - any other path: 404 "Not found".
 */
export async function applyEmailRequest(email: Email, path: string, text: string): Promise<EmailReply> {
  if (path === "/api/email") {
    return { status: 200, body: JSON.stringify(email.state()) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {
    const issuePath = error.issues[0]?.path.join(".") ?? "";
    return {
      status: 400,
      body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
    };
  };

  if (path === "/api/email/connect") {
    const result = connectInboxInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.connect(result.data)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  if (path === "/api/email/check") {
    const result = chatEmptyInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(email.check()) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  if (path === "/api/email/remove") {
    const result = inboxIdInput.safeParse(parsed);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(await email.remove(result.data.inboxId)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: error.status, body: error.message };
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}

/**
 * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after
 * "?". parseQuery(query) null: 400 "Invalid input" (it already turns "limit" and "offset" into
 * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:
 * 400 "Invalid input: <path>" (or "Invalid input"), never a value.
 * - "/api/agent/email-inboxes": 200, emailInboxesReport(email.state())
 * - "/api/agent/search-email": 200, markSubmitted(searchEmailReport(await email.search(data),
 *   data.offset), data.inboxId, RECEIPTS_FILE of `dir`); a DataFileError: 500 with its message
 * - "/api/agent/read-email": 200, readEmailReport(await email.read(data))
 * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and
 * 500). Other errors are not caught. Any other path: 404 "Not found".
 */
export async function readAgentEmail(email: Email, path: string, query: string, dir: string): Promise<EmailReply> {
  const invalid = (error: { issues: { path: PropertyKey[] }[] }): EmailReply => {
    const issuePath = error.issues[0]?.path.join(".") ?? "";
    return {
      status: 400,
      body: issuePath ? `Invalid input: ${issuePath}` : "Invalid input",
    };
  };

  if (path === "/api/agent/email-inboxes") {
    const queryData = parseQuery(query);
    if (queryData === null) return { status: 400, body: "Invalid input" };
    const result = emailInboxesInput.safeParse(queryData);
    if (!result.success) return invalid(result.error);
    try {
      return { status: 200, body: JSON.stringify(emailInboxesReport(email.state())) };
    } catch (error) {
      if (error instanceof EmailError) return { status: 400, body: error.message };
      throw error;
    }
  }

  if (path === "/api/agent/search-email") {
    const queryData = parseQuery(query);
    if (queryData === null) return { status: 400, body: "Invalid input" };
    const result = searchEmailInput.safeParse(queryData);
    if (!result.success) return invalid(result.error);
    try {
      const page = await email.search(result.data);
      const receipts = await readDataFile(dir, RECEIPTS_FILE);
      const report = searchEmailReport(page, result.data.offset);
      return { status: 200, body: JSON.stringify(markSubmitted(report, result.data.inboxId, receipts)) };
    } catch (error) {
      if (error instanceof DataFileError) return { status: 500, body: error.message };
      if (error instanceof EmailError) return { status: 400, body: error.message };
      throw error;
    }
  }

  if (path === "/api/agent/read-email") {
    const queryData = parseQuery(query);
    if (queryData === null) return { status: 400, body: "Invalid input" };
    const result = readEmailInput.safeParse(queryData);
    if (!result.success) return invalid(result.error);
    try {
      const body = await email.read(result.data);
      return { status: 200, body: JSON.stringify(readEmailReport(body)) };
    } catch (error) {
      if (error instanceof EmailError) return { status: 400, body: error.message };
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}
