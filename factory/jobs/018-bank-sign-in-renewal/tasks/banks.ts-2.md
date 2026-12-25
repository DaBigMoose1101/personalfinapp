target: packages/server/src/banks.ts
markers: bank-sign-in, watch-sign-in, finish-sign-in

## Functions
```ts
  // FACTORY:BEGIN bank-sign-in
  /**
   * Starts renewing one bank's sign-in on Plaid's page (bankId is its itemId). It is async, so every
   * throw rejects. Checks, in this order:
   * 1. this.setup set: BankError(this.setup, 409). this.closed: BankError(BUSY_MESSAGE, 409).
   * 2. status "connecting", this.signInBankId === bankId and this.linkUrl !== null: resolve with
   *    this.state() and make no new link.
   * 3. status not "idle": BankError(BUSY_MESSAGE, 409).
   * 4. no item with itemId === bankId: BankError(UNKNOWN_BANK_MESSAGE, 404). !this.needSignIn.has(
   *    bankId): BankError(NO_SIGN_IN_NEEDED_MESSAGE, 409).
   * 5. Otherwise like connect(). Before the first await: status "connecting", this.signInBankId =
   *    bankId, error null, linkUrl null, this.linkAbort = a new AbortController. Then
   *    this.client!.createSignInLink(item.accessToken, abort.signal), passed through this.track. If the
   *    signal was aborted meanwhile (cancel or close), resolve with this.state() and start nothing,
   *    whether the call failed or not (but leave this.signInBankId null if close() aborted it, with
   *    status "idle"). If it fails: status "idle", signInBankId null, and throw
   *    BankError(bankErrorMessage(error), 502). Else set linkUrl to url, start
   *    this.track(this.watchSignIn(item, linkToken, abort.signal)) without awaiting it, and resolve
   *    with this.state().
   */
  async signIn(bankId: string): Promise<BankState> {
    throw new Error("not implemented");
  }
  // FACTORY:END bank-sign-in

  // FACTORY:BEGIN watch-sign-in
  /**
   * Waits for the user to finish signing in again on Plaid's page. Never rejects. Follows watchLink:
   * start = this.now(). Loop: await this.wait(LINK_CHECK_MS, signal); return if signal.aborted;
   * result = this.client!.linkResult(linkToken, signal); return if signal.aborted (also after a
   * failure).
   * - it failed with a PlaidError of code "UNREACHABLE": keep looping (subject to the time limit);
   * - it failed otherwise: this.endConnect(bankErrorMessage(error)); return;
   * - "done" or "ended" (treated alike): await this.finishSignIn(item); return. The public token is
   *   never exchanged, institutions are never compared and the items file is never written;
   * - "waiting" or UNREACHABLE: if this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS,
   *   this.endConnect(SIGN_IN_UNFINISHED_MESSAGE); return.
   */
  private async watchSignIn(item: PlaidItem, linkToken: string, signal: AbortSignal): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END watch-sign-in

  // FACTORY:BEGIN finish-sign-in
  /**
   * Plaid's page is finished; a sync decides whether it worked. Never rejects. Before the first
   * await: status "syncing", linkUrl null, signInBankId null, error null. Then await
   * this.syncOne(item) once. Then this.endConnect(SIGN_IN_UNFINISHED_MESSAGE) if
   * this.needSignIn.has(item.itemId), else this.endConnect(null).
   */
  private async finishSignIn(item: PlaidItem): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END finish-sign-in
```

## Context
In the same file, `connect()`, `watchLink()`, `finishLink()`, `syncOne()`, `track()`, `endConnect()`, `BankError`, `bankErrorMessage` and the constants are the model and helpers. `PlaidClient.createSignInLink(accessToken, signal): Promise<{ linkToken, url }>`. `signIn` must be `async` and must not await anything before setting status to "connecting".

## Tests
packages/server/src/banks.test.ts, describe "signIn".

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.

