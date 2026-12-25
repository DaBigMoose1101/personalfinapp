target: packages/server/src/banks.ts
markers: bank-state, bank-cancel, end-connect, sync-one

## Functions
```ts
  // FACTORY:BEGIN bank-state
  /**
   * A fresh copy of what the dashboard may see:
   * { status, setup, linkUrl, signInBankId: this.signInBankId, banks, error }. banks is one per
   * this.items, in order: { id: itemId, name: institution, syncedAt and skippedAccounts from the
   * this.syncStates entry with that itemId (null and 0 if none), error: this.errors.get(itemId) ??
   * null, needsSignIn: this.needSignIn.has(itemId) }. Never contains an access token, link token or
   * public token.
   */
  state(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END bank-state

  // FACTORY:BEGIN bank-cancel
  /**
   * Only when status is "connecting": aborts this.linkAbort, sets linkAbort null, status "idle",
   * linkUrl null, signInBankId null and error null. In every other status does nothing. A bank stays
   * marked as needing a sign-in. Returns this.state().
   */
  cancel(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END bank-cancel

  // FACTORY:BEGIN end-connect
  /**
   * Ends a connect or sign-in attempt: status "idle", linkUrl null, signInBankId null,
   * error = `error`.
   */
  private endConnect(error: string | null): void {
    throw new Error("not implemented");
  }
  // FACTORY:END end-connect

  // FACTORY:BEGIN sync-one
  /**
   * Syncs one bank and returns whether its history is complete. Never rejects. In a try:
   * 1. needed = await this.client!.needsSignIn(item.accessToken, this.closing.signal); if true, throw
   *    new PlaidError("ITEM_LOGIN_REQUIRED") (nothing is fetched).
   * 2. states = readDataFile(this.dir, SYNC_STATE_FILE); cursor = that item's entry's cursor, or null.
   * 3. update = await fetchBank(this.client!, item, cursor, this.closing.signal); if closing, return
   *    false without writing.
   * 4. await applyBankUpdate(this.dir, item.itemId, update, this.now()); this.syncStates =
   *    readDataFile(this.dir, SYNC_STATE_FILE); this.errors.delete(item.itemId);
   *    this.needSignIn.delete(item.itemId); return update.historyComplete.
   * On failure, unless closing: a PlaidError of code "ITEM_LOGIN_REQUIRED" (from any step) does
   * this.needSignIn.add(item.itemId) and this.errors.delete(item.itemId); any other failure does
   * this.errors.set(item.itemId, bankErrorMessage(error)) and leaves this.needSignIn unchanged.
   * Return false. While closing, change nothing and return false.
   */
  private async syncOne(item: PlaidItem): Promise<boolean> {
    throw new Error("not implemented");
  }
  // FACTORY:END sync-one
```

## Context
These are changes to existing methods. Their code before this change (extend it, per the new doc comments):
```ts
  state(): BankState {
    const banks = this.items.map((item) => {
      const syncState = this.syncStates.find((s) => s.itemId === item.itemId);
      return {
        id: item.itemId,
        name: item.institution,
        syncedAt: syncState?.syncedAt ?? null,
        skippedAccounts: syncState?.skippedAccounts ?? 0,
        error: this.errors.get(item.itemId) ?? null,
      };
    });

    return {
      status: this.status,
      setup: this.setup,
      linkUrl: this.linkUrl,
      banks,
      error: this.error,
    };
  }

  cancel(): BankState {
    if (this.status !== "connecting") {
      return this.state();
    }
    this.linkAbort?.abort();
    this.linkAbort = null;
    this.status = "idle";
    this.linkUrl = null;
    this.error = null;
    return this.state();
  }

  private endConnect(error: string | null): void {
    this.status = "idle";
    this.linkUrl = null;
    this.error = error;
  }

  private async syncOne(item: PlaidItem): Promise<boolean> {
    try {
      const states: SyncState[] = await readDataFile(this.dir, SYNC_STATE_FILE);
      const entry = states.find((s) => s.itemId === item.itemId);
      const cursor = entry?.cursor ?? null;

      const update = await fetchBank(this.client!, item, cursor, this.closing.signal);

      if (this.closing.signal.aborted) {
        return false;
      }

      await applyBankUpdate(this.dir, item.itemId, update, this.now());

      this.syncStates = await readDataFile(this.dir, SYNC_STATE_FILE);
      this.errors.delete(item.itemId);
      return update.historyComplete;
    } catch (error) {
      if (!this.closing.signal.aborted) {
        this.errors.set(item.itemId, bankErrorMessage(error));
      }
      return false;
    }
  }
```
New fields on the class: `needSignIn: Set<string>`, `signInBankId: string | null`. `PlaidClient.needsSignIn(accessToken, signal): Promise<boolean>`. `ConnectedBank` and `BankState`: packages/shared/src/banks.ts.

## Tests
packages/server/src/banks.test.ts, describe "createBanks", "detecting a bank that needs a new sign-in", "sync", "cancel".

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.
- Do not touch bank-sign-in, watch-sign-in or finish-sign-in; they are done in a later step.
