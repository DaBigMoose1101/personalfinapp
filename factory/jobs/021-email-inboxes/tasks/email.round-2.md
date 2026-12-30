target: packages/server/src/email.ts
markers: email-connect, email-remove

## Current code

```ts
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
        checkedAt: (this.options.now?.() ?? new Date()).toISOString(),
      });

      return this.state();
    });
  }
  // FACTORY:END email-connect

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
      if (!this.accounts.some((a) => a.id === inboxId)) {
        throw new EmailError(UNKNOWN_INBOX_MESSAGE, 404);
      }

      const newAccounts = this.accounts.filter((a) => a.id !== inboxId);

      await writeDataFile(
        this.options.configDir,
        emailInboxesFile(this.options.fileName),
        newAccounts,
      );

      this.accounts = newAccounts;

      const controller = this.aborts.get(inboxId);
      controller?.abort();
      this.aborts.delete(inboxId);

      this.statuses.delete(inboxId);

      return this.state();
    });
  }
  // FACTORY:END email-remove
```

## Failures, diagnosis and fixes
A reconnect that is still signing in when its inbox is removed saves the inbox and password again. Follow the updated doc comments.
1. email-connect: after the sample/setup checks, const key = `${input.provider} ${input.address.toLowerCase()}` and const removed = this.removals.get(key) ?? 0, both BEFORE this.options.source.check is called.
2. email-connect: inside enqueue, after the closed check and before anything is written: if ((this.removals.get(key) ?? 0) !== removed) throw new EmailError(REMOVED_MESSAGE, 409).
3. email-remove: after `this.accounts = newAccounts`, find the removed account (look it up BEFORE filtering) and do this.removals.set(its key, (this.removals.get(its key) ?? 0) + 1), with the key built from its provider and lowercased address.

## Context
The class already has `private removals = new Map<string, number>();` and REMOVED_MESSAGE is imported.

## Tests
packages/server/src/email.test.ts, describe 'removing during a sign-in'

## Constraints
Use only the file's existing imports. Don't add module-level functions, exports or imports (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. Keep the doc comment above the function.

Do not deliberate at length; apply the numbered fixes and call write_function.
