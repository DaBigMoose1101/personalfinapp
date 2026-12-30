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
import { parseQuery } from "./agent-api.ts";
import type { Email } from "./email.ts";
import { EmailError, type MailBody, type MailPage } from "./mail-source.ts";

export type EmailReply = { status: 200 | 400 | 404 | 409 | 502; body: string };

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
export type ReadEmailReport = {
  messageId: string;
  receivedAt: string;
  attachments: number;
  truncated: boolean;
  untrusted: Untrusted & { body: string };
};

// FACTORY:BEGIN email-inboxes-report
/**
 * What the agent may know: exactly { sample, setup, inboxes: [{ inboxId: id, name, status,
 * checkedAt }] }. Never an address, provider or password, and no other key.
 */
export function emailInboxesReport(state: EmailState): EmailInboxesReport {
  throw new Error("not implemented");
}
// FACTORY:END email-inboxes-report

// FACTORY:BEGIN search-email-report
/**
 * The cleaned page: { total, nextOffset, messages }, with exactly the keys of
 * SearchEmailReport. nextOffset is offset + page.messages.length when that is less than total
 * and the page is not empty, else null. senderName, senderAddress and subject go through
 * cleanEmailLine and appear only inside `untrusted`. Extra properties of a message (such as a
 * body) are never copied.
 */
export function searchEmailReport(page: MailPage, offset: number): SearchEmailReport {
  throw new Error("not implemented");
}
// FACTORY:END search-email-report

// FACTORY:BEGIN read-email-report
/**
 * The cleaned message, with exactly the keys of ReadEmailReport. body is
 * cleanEmailText(message.body, MAX_BODY_CHARS); truncated is message.cut or the cleaning's
 * truncated. senderName, senderAddress and subject go through cleanEmailLine; those four texts
 * appear only inside `untrusted`.
 */
export function readEmailReport(message: MailBody): ReadEmailReport {
  throw new Error("not implemented");
}
// FACTORY:END read-email-report

// FACTORY:BEGIN apply-email-request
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
  throw new Error("not implemented");
}
// FACTORY:END apply-email-request

// FACTORY:BEGIN read-agent-email
/**
 * Answers one of AGENT_EMAIL_ROUTES (GET) whose token has been checked. `query` is the text after
 * "?". parseQuery(query) null: 400 "Invalid input" (it already turns "limit" and "offset" into
 * numbers). Then safeParse by path: emailInboxesInput, searchEmailInput, readEmailInput; failure:
 * 400 "Invalid input: <path>" (or "Invalid input"), never a value.
 * - "/api/agent/email-inboxes": 200, emailInboxesReport(email.state())
 * - "/api/agent/search-email": 200, searchEmailReport(await email.search(data), data.offset)
 * - "/api/agent/read-email": 200, readEmailReport(await email.read(data))
 * Every EmailError becomes status 400 with its message (the MCP client passes on only 400 and
 * 500). Other errors are not caught. Any other path: 404 "Not found".
 */
export async function readAgentEmail(email: Email, path: string, query: string): Promise<EmailReply> {
  throw new Error("not implemented");
}
// FACTORY:END read-agent-email
