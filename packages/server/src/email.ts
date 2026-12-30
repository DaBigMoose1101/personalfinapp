// The connected inboxes of one data set: connecting, checking, removing, searching and reading.
import { randomUUID } from "node:crypto";
import type { ConnectInboxInput, ReadEmailInput, SearchEmailInput } from "@finapp/shared/agent-inputs";
import { EMAIL_PROVIDERS, type EmailState, type InboxStatus } from "@finapp/shared/email";
import { emailInboxesFile, loadEmailInboxes } from "./email-files.ts";
import {
  EmailError,
  MAX_INBOXES,
  REFUSED_MESSAGE,
  REMOVED_MESSAGE,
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
  /** Provider and lowercased address to how often such an inbox has been removed. */
  private removals = new Map<string, number>();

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
    const providerCount = new Map<string, number>();
    const inboxes = this.accounts.map((account) => {
      const providerInfo = EMAIL_PROVIDERS.find((p) => p.id === account.provider);
      const label = providerInfo?.label ?? account.provider;
      const count = providerCount.get(account.provider) ?? 0;
      providerCount.set(account.provider, count + 1);
      const name = count === 0 ? label : `${label} ${count + 1}`;
      const statusInfo = this.statuses.get(account.id);
      return {
        id: account.id,
        name,
        provider: account.provider,
        address: account.address,
        status: statusInfo?.status ?? "unchecked",
        checkedAt: statusInfo?.checkedAt ?? null,
      };
    });
    return {
      sample: this.options.sample,
      checking: this.checking,
      setup: this.setup,
      inboxes,
    };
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
    if (this.closed) {
      return Promise.reject(new EmailError(UNREACHABLE_MESSAGE, 502));
    }

    let controller = this.aborts.get(account.id);
    if (!controller) {
      controller = new AbortController();
      this.aborts.set(account.id, controller);
    }

    const signal = AbortSignal.any([this.closing.signal, controller.signal]);

    const promise = work(signal).then(
      (result) => {
        if (!signal.aborted && this.accounts.some((a) => a.id === account.id)) {
          this.statuses.set(account.id, {
            status: "ok",
            checkedAt: (this.options.now?.() ?? new Date()).toISOString(),
          });
        }
        return result;
      },
      (error: unknown) => {
        if (!signal.aborted && this.accounts.some((a) => a.id === account.id)) {
          let status: InboxStatus;
          if (error instanceof EmailError) {
            if (error.message === REFUSED_MESSAGE) {
              status = "refused";
            } else if (error.status === 502) {
              status = "unreachable";
            } else {
              status = "ok";
            }
          } else {
            status = "unreachable";
          }
          this.statuses.set(account.id, {
            status,
            checkedAt: (this.options.now?.() ?? new Date()).toISOString(),
          });
        }
        if (!(error instanceof EmailError)) {
          throw new EmailError(UNREACHABLE_MESSAGE, 502);
        }
        throw error;
      }
    );

    this.running.add(promise);
    promise.then(
      () => this.running.delete(promise),
      () => this.running.delete(promise)
    );

    return promise;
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
   * - before contacting the source, note this.removals.get(key) ?? 0, where key is
   *   `${provider} ${address.toLowerCase()}`.
   * - account = { id: existing id or randomUUID(), provider, address, password };
   *   await this.options.source.check(account, this.closing.signal), tracked in this.running.
   *   Do not record a status yet and save nothing on failure: reject with its EmailError (any
   *   other error: EmailError(UNREACHABLE_MESSAGE, 502)).
   * - then await enqueue(async () => ...): if closed, throw EmailError(UNREACHABLE_MESSAGE, 502).
   *   If this.removals.get(key) ?? 0 differs from the noted number, the user removed this inbox
   *   while it was signing in: throw EmailError(REMOVED_MESSAGE, 409) and save nothing.
   *   Look up the existing one AGAIN (by provider and address); if found, use its id and replace
   *   it in place; else if already MAX_INBOXES throw TOO_MANY (409); else append. Write the new
   *   list with writeDataFile(configDir, emailInboxesFile(fileName), list), and only after the
   *   write succeeds assign this.accounts. Set the status "ok" with the time.
   * Returns this.state().
   */
  async connect(input: ConnectInboxInput): Promise<EmailState> {
    if (this.options.sample) {
      throw new EmailError(SAMPLE_MODE_MESSAGE, 409);
    }
    if (this.setup) {
      throw new EmailError(this.setup, 409);
    }

    const key = `${input.provider} ${input.address.toLowerCase()}`;
    const removed = this.removals.get(key) ?? 0;

    const existing = this.accounts.find(
      (a) =>
        a.provider === input.provider &&
        a.address.toLowerCase() === input.address.toLowerCase(),
    );

    if (!existing && this.accounts.length >= MAX_INBOXES) {
      throw new EmailError(TOO_MANY_INBOXES_MESSAGE, 409);
    }

    const account: MailAccount = {
      id: existing?.id ?? randomUUID(),
      provider: input.provider,
      address: input.address,
      password: input.password,
    };

    const checkPromise = this.options.source.check(account, this.closing.signal);
    this.running.add(checkPromise);
    checkPromise.then(
      () => this.running.delete(checkPromise),
      () => this.running.delete(checkPromise),
    );

    try {
      await checkPromise;
    } catch (error: unknown) {
      if (error instanceof EmailError) {
        throw error;
      }
      throw new EmailError(UNREACHABLE_MESSAGE, 502);
    }

    return await enqueue(async () => {
      if (this.closed) {
        throw new EmailError(UNREACHABLE_MESSAGE, 502);
      }

      if ((this.removals.get(key) ?? 0) !== removed) {
        throw new EmailError(REMOVED_MESSAGE, 409);
      }

      const existing2 = this.accounts.find(
        (a) =>
          a.provider === input.provider &&
          a.address.toLowerCase() === input.address.toLowerCase(),
      );

      let newAccounts: MailAccount[];
      if (existing2) {
        newAccounts = this.accounts.map((a) =>
          a.id === existing2.id
            ? { ...a, address: input.address, password: input.password }
            : a,
        );
      } else if (this.accounts.length >= MAX_INBOXES) {
        throw new EmailError(TOO_MANY_INBOXES_MESSAGE, 409);
      } else {
        newAccounts = [...this.accounts, account];
      }

      await writeDataFile(
        this.options.configDir,
        emailInboxesFile(this.options.fileName),
        newAccounts,
      );

      this.accounts = newAccounts;

      const targetId = existing2?.id ?? account.id;
      this.statuses.set(targetId, {
        status: "ok",
        checkedAt: (this.options.now?.() ?? new Date()).toISOString(),
      });

      return this.state();
    });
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
    if (this.checking || this.closed || this.accounts.length === 0) {
      return this.state();
    }

    this.checking = true;
    const state = this.state();

    const promises = this.accounts.map((account) =>
      this.run(account, (signal) => this.options.source.check(account, signal))
    );

    Promise.allSettled(promises).then(() => {
      this.checking = false;
    });

    return state;
  }
  // FACTORY:END email-check

  // FACTORY:BEGIN email-remove
  /**
   * Sample mode: EmailError(SAMPLE_MODE_MESSAGE, 409); setup not null: EmailError(setup, 409).
   * Then inside await enqueue(async () => ...): unknown id: EmailError(UNKNOWN_INBOX_MESSAGE,
   * 404); write the list without it (writeDataFile as in connect); only after that assign
   * this.accounts, add 1 to this.removals for the removed account's key (as in connect), abort and delete its controller in this.aborts, and delete its status.
   * Returns this.state().
   */
  async remove(inboxId: string): Promise<EmailState> {
    if (this.options.sample) {
      throw new EmailError(SAMPLE_MODE_MESSAGE, 409);
    }
    if (this.setup) {
      throw new EmailError(this.setup, 409);
    }

    return await enqueue(async () => {
      const removedAccount = this.accounts.find((a) => a.id === inboxId);
      if (!removedAccount) {
        throw new EmailError(UNKNOWN_INBOX_MESSAGE, 404);
      }

      const newAccounts = this.accounts.filter((a) => a.id !== inboxId);

      await writeDataFile(
        this.options.configDir,
        emailInboxesFile(this.options.fileName),
        newAccounts,
      );

      this.accounts = newAccounts;

      const removedKey = `${removedAccount.provider} ${removedAccount.address.toLowerCase()}`;
      this.removals.set(removedKey, (this.removals.get(removedKey) ?? 0) + 1);

      const controller = this.aborts.get(inboxId);
      controller?.abort();
      this.aborts.delete(inboxId);

      this.statuses.delete(inboxId);

      return this.state();
    });
  }
  // FACTORY:END email-remove

  // FACTORY:BEGIN email-find
  /** The account with that id, else throws EmailError(UNKNOWN_INBOX_MESSAGE, 404). */
  private find(inboxId: string): MailAccount {
    const account = this.accounts.find((a) => a.id === inboxId);
    if (!account) {
      throw new EmailError(UNKNOWN_INBOX_MESSAGE, 404);
    }
    return account;
  }
  // FACTORY:END email-find

  // FACTORY:BEGIN email-search
  /**
   * account = this.find(input.inboxId), then this.run with source.search(account, { text,
   * sender, from, to, limit, offset } taken from input (no inboxId), signal).
   */
  async search(input: SearchEmailInput): Promise<MailPage> {
    const account = this.find(input.inboxId);
    return this.run(account, (signal) =>
      this.options.source.search(account, {
        text: input.text,
        sender: input.sender,
        from: input.from,
        to: input.to,
        limit: input.limit,
        offset: input.offset,
      }, signal)
    );
  }
  // FACTORY:END email-search

  // FACTORY:BEGIN email-read
  /** account = this.find(input.inboxId), then this.run with source.read(account, input.messageId, signal). */
  async read(input: ReadEmailInput): Promise<MailBody> {
    const account = this.find(input.inboxId);
    return this.run(account, (signal) =>
      this.options.source.read(account, input.messageId, signal)
    );
  }
  // FACTORY:END email-read

  // FACTORY:BEGIN email-close
  /**
   * Marks closed, aborts this.closing (which stops every operation), and resolves once
   * everything in this.running has settled (Promise.allSettled). Safe to call twice.
   */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.closing.abort();
    await Promise.allSettled(this.running);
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
  if (options.sample) {
    return new EmailManager(options, [SAMPLE_ACCOUNT], null);
  }
  const { inboxes, setup } = await loadEmailInboxes(options.configDir, options.fileName);
  return new EmailManager(options, inboxes, setup);
}
// FACTORY:END create-email
