// What a source of mail gives: the interface of imap-source.ts and sample-mail.ts.
// Everything here is raw and must be cleaned before it leaves the server.
import type { EmailProviderId } from "@finapp/shared/email";

export type MailAccount = { id: string; provider: EmailProviderId; address: string; password: string };
export type MailSummary = {
  /** "<UIDVALIDITY>-<UID>" */
  messageId: string;
  /** The arrival time, ISO 8601 in UTC. */
  receivedAt: string;
  attachments: number;
  senderName: string;
  senderAddress: string;
  subject: string;
};
export type MailBody = MailSummary & { body: string; cut: boolean };
export type MailQuery = { text?: string; sender?: string; from?: string; to?: string; limit: number; offset: number };
export type MailPage = { total: number; messages: MailSummary[] };

export interface MailSource {
  check(account: MailAccount, signal: AbortSignal): Promise<void>;
  search(account: MailAccount, query: MailQuery, signal: AbortSignal): Promise<MailPage>;
  read(account: MailAccount, messageId: string, signal: AbortSignal): Promise<MailBody>;
}

export const MAX_INBOXES = 5;

export const REFUSED_MESSAGE = "The email provider refused the sign-in. Check the address and app password.";
export const UNREACHABLE_MESSAGE = "Couldn't reach the email provider. Try again.";
export const TOO_SLOW_MESSAGE = "The inbox took too long to answer. Try again.";
export const GONE_MESSAGE = "That email is no longer there. Search again.";
export const REMOVED_MESSAGE = "That inbox was removed while it was connecting";
export const UNKNOWN_INBOX_MESSAGE = "That inbox isn't connected.";
export const TOO_MANY_INBOXES_MESSAGE = "You can connect up to 5 inboxes.";
export const SAMPLE_MODE_MESSAGE =
  "Sample mode uses made-up mail. Start the app with your real banks or the Plaid sandbox to connect an inbox.";

/** Always one of the fixed messages above (or a setup message): never a cause, never server text. */
export class EmailError extends Error {
  override name = "EmailError";
  status: 400 | 404 | 409 | 502;
  constructor(message: string, status: 400 | 404 | 409 | 502) {
    super(message);
    this.status = status;
  }
}
