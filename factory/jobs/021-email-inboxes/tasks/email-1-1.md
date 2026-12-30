target: packages/server/src/email.ts
markers: email-state, email-run, email-check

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
```

## Context
Read packages/server/src/email.ts for the class fields and imports. EmailState and EMAIL_PROVIDERS: packages/shared/src/email.ts. enqueue: packages/server/src/queue.ts. writeDataFile(dir, file, value): packages/server/src/storage.ts. emailInboxesFile(name): packages/server/src/email-files.ts. Other types: packages/server/src/mail-source.ts (MailAccount, MailQuery, MailSummary, MailBody, MailPage, MailSource, EmailError and messages). These are methods of class EmailManager: write each as a method.

Do not deliberate at length: the doc comments are complete. Where something is not said, choose the simplest reading and write the function with write_function.

## Tests
packages/server/src/email.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
