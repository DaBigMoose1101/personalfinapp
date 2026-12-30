// The connected inboxes of one data set: connecting, checking, removing, searching and reading.
import { randomUUID } from "node:crypto";
import type { ConnectInboxInput, ReadEmailInput, SearchEmailInput } from "@finapp/shared/agent-inputs";
import { EMAIL_PROVIDERS, type EmailState, type InboxStatus } from "@finapp/shared/email";
import { emailInboxesFile, loadEmailInboxes } from "./email-files.ts";
import {
  EmailError,
  MAX_INBOXES,
  REFUSED_MESSAGE,
  SAMPLE_MODE_MESSAGE,
  TOO_MANY_INBOXES_MESSAGE,
  UNKNOWN_INBOX_MESSAGE,
  UNREACHABLE_MESSAGE,
  type MailAccount,
  type MailBody,
  type MailPage,
  type MailSource,
} from "./mail-source.ts";
import { enqueue } from "./queue.ts";
import { SAMPLE_ACCOUNT } from "./sample-mail.ts";
import { writeDataFile } from "./storage.ts";

export type Email = {
  state(): EmailState;
  connect(input: ConnectInboxInput): Promise<EmailState>;
  check(): EmailState;
  remove(inboxId: string): Promise<EmailState>;
  search(input: SearchEmailInput): Promise<MailPage>;
  read(input: ReadEmailInput): Promise<MailBody>;
  close(): Promise<void>;
};

export type EmailOptions = {
  source: MailSource;
  sample: boolean;
  configDir: string;
  /** The inbox file's name; not used in sample mode. */
  fileName: string;
  now?: () => Date;
};

export class EmailManager implements Email {
  private options: EmailOptions;
  private accounts: MailAccount[];
  private setup: string | null;
  private checking = false;
  private closed = false;
  /** Inbox id to its last result. An inbox without one is "unchecked". */
  private statuses = new Map<string, { status: InboxStatus; checkedAt: string }>();
  /** Inbox id to the controller that aborts its operations. */
  private aborts = new Map<string, AbortController>();
  /** Aborts every operation, including a connect still signing in. */
  private closing = new AbortController();
  /** Operations on the source that have not settled. */
  private running = new Set<Promise<unknown>>();

  constructor(options: EmailOptions, accounts: MailAccount[], setup: string | null) {
    this.options = options;
    this.accounts = accounts;
    this.setup = setup;
  }

  // FACTORY:BEGIN email-state
  /**
   * A fresh copy: { sample, checking, setup, inboxes }, one inbox per this.accounts in order:
   * { id, name, provider, address, status, checkedAt }. name is the provider's label from
   * EMAIL_PROVIDERS, with " 2", " 3", ... for later accounts of the same provider. status and
   * checkedAt come from this.statuses, else "unchecked" and null. Never the password.
   */
  state(): EmailState {
    throw new Error("not implemented");
  }
  // FACTORY:END email-state

  // FACTORY:BEGIN email-run
  /**
   * Runs one source operation for an inbox and records how it went. The signal given to `work`
   * is AbortSignal.any([this.closing.signal, the controller of account.id in this.aborts
   * (created if missing)]). The promise is kept in this.running until it settles. If already
   * closed, reject with new EmailError(UNREACHABLE_MESSAGE, 502) without calling `work`.
   * Afterwards, only if the signal is not aborted and the account id is still in this.accounts,
   * set this.statuses: success -> "ok"; EmailError with REFUSED_MESSAGE -> "refused"; EmailError
   * with status 502 otherwise -> "unreachable"; any other EmailError (the inbox answered) ->
   * "ok"; any other error -> "unreachable". checkedAt is now().toISOString() (options.now or
   * new Date()). Resolves with work's result; rejects with its EmailError, and replaces any
   * other error with new EmailError(UNREACHABLE_MESSAGE, 502).
   */
  private run<T>(account: MailAccount, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-run

  // FACTORY:BEGIN email-connect
  /**
   * In order:
   * - sample mode: EmailError(SAMPLE_MODE_MESSAGE, 409); setup not null: EmailError(setup, 409).
   *   Neither contacts the source.
   * - "existing" = the account with the same provider and the same address ignoring case. No
   *   existing one and already MAX_INBOXES: EmailError(TOO_MANY_INBOXES_MESSAGE, 409), before
   *   contacting the source.
   * - account = { id: existing id or randomUUID(), provider, address, password };
   *   await this.options.source.check(account, this.closing.signal), tracked in this.running.
   *   Do not record a status yet and save nothing on failure: reject with its EmailError (any
   *   other error: EmailError(UNREACHABLE_MESSAGE, 502)).
   * - then await enqueue(async () => ...): if closed, throw EmailError(UNREACHABLE_MESSAGE, 502).
   *   Look up the existing one AGAIN (by provider and address); if found, use its id and replace
   *   it in place; else if already MAX_INBOXES throw TOO_MANY (409); else append. Write the new
   *   list with writeDataFile(configDir, emailInboxesFile(fileName), list), and only after the
   *   write succeeds assign this.accounts. Set the status "ok" with the time.
   * Returns this.state().
   */
  async connect(input: ConnectInboxInput): Promise<EmailState> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-connect

  // FACTORY:BEGIN email-check
  /**
   * Starts checking every inbox and returns this.state() at once, with checking true. If a check
   * is already running, or there are no inboxes, or closed, only return this.state() (checking
   * stays as it is). Each inbox: this.run(account, (signal) => source.check(account, signal)),
   * all at the same time, failures swallowed (run records them). checking becomes false when
   * all have settled. Never throws, never leaves an unhandled rejection.
   */
  check(): EmailState {
    throw new Error("not implemented");
  }
  // FACTORY:END email-check

  // FACTORY:BEGIN email-remove
  /**
   * Sample mode: EmailError(SAMPLE_MODE_MESSAGE, 409); setup not null: EmailError(setup, 409).
   * Then inside await enqueue(async () => ...): unknown id: EmailError(UNKNOWN_INBOX_MESSAGE,
   * 404); write the list without it (writeDataFile as in connect); only after that assign
   * this.accounts, abort and delete its controller in this.aborts, and delete its status.
   * Returns this.state().
   */
  async remove(inboxId: string): Promise<EmailState> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-remove

  // FACTORY:BEGIN email-find
  /** The account with that id, else throws EmailError(UNKNOWN_INBOX_MESSAGE, 404). */
  private find(inboxId: string): MailAccount {
    throw new Error("not implemented");
  }
  // FACTORY:END email-find

  // FACTORY:BEGIN email-search
  /**
   * account = this.find(input.inboxId), then this.run with source.search(account, { text,
   * sender, from, to, limit, offset } taken from input (no inboxId), signal).
   */
  async search(input: SearchEmailInput): Promise<MailPage> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-search

  // FACTORY:BEGIN email-read
  /** account = this.find(input.inboxId), then this.run with source.read(account, input.messageId, signal). */
  async read(input: ReadEmailInput): Promise<MailBody> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-read

  // FACTORY:BEGIN email-close
  /**
   * Marks closed, aborts this.closing (which stops every operation), and resolves once
   * everything in this.running has settled (Promise.allSettled). Safe to call twice.
   */
  async close(): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END email-close
}

// FACTORY:BEGIN create-email
/**
 * Sample mode: new EmailManager(options, [SAMPLE_ACCOUNT], null): no file is read. Otherwise
 * const { inboxes, setup } = await loadEmailInboxes(options.configDir, options.fileName) and
 * new EmailManager(options, inboxes, setup). Contacts no source.
 */
export async function createEmail(options: EmailOptions): Promise<Email> {
  throw new Error("not implemented");
}
// FACTORY:END create-email
