target: packages/server/src/email.ts
markers: email-run, email-connect

## Current code

```ts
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
            checkedAt: (this.options.now ?? new Date()).toISOString(),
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
            checkedAt: (this.options.now ?? new Date()).toISOString(),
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
    if (this.options.sample) {
      throw new EmailError(SAMPLE_MODE_MESSAGE, 409);
    }
    if (this.setup) {
      throw new EmailError(this.setup, 409);
    }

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
        checkedAt: (this.options.now ?? new Date()).toISOString(),
      });

      return this.state();
    });
  }
  // FACTORY:END email-connect
```

## Failures, diagnosis and fixes
```
TypeError: (this.options.now ?? (intermediate value)).toISOString is not a function
```
1. options.now is a function `() => Date`. In every place write `(this.options.now?.() ?? new Date()).toISOString()`.
2. Change nothing else.

## Context


## Tests
packages/server/src/email.test.ts

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
