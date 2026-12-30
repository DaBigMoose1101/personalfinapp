target: packages/server/src/email.ts
markers: email-state, email-run, email-connect, email-check, email-remove

## Functions

```ts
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
```

## Context
Read packages/server/src/email.ts for the class fields and imports. EmailState and EMAIL_PROVIDERS: packages/shared/src/email.ts. enqueue: packages/server/src/queue.ts. writeDataFile(dir, file, value): packages/server/src/storage.ts. emailInboxesFile(name): packages/server/src/email-files.ts. Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). These are methods of class EmailManager: write each as a method.

## Tests
packages/server/src/email.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
