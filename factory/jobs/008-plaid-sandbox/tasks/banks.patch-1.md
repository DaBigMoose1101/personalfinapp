target: packages/server/src/banks.ts
markers: banks-connect, banks-finish-link, banks-close

## Current code

```ts
  // FACTORY:BEGIN banks-connect
  /**
   * Throws BankError(this.setup, 409) while setup is set, and BankError(BUSY_MESSAGE, 409) unless
   * status is "idle" (also after close()). (This is an async method, so a throw rejects.) Before the
   * first await: status "connecting", error null, linkUrl null, this.linkAbort = a new
   * AbortController. Then this.client!.createLink(signal of linkAbort), passing that promise through
   * this.track so close() waits for it. If linkAbort was aborted meanwhile (cancel or close),
   * resolve with this.state() and start nothing, whether createLink failed or not. If it fails:
   * status "idle" and throw BankError(bankErrorMessage(error), 502). Else set linkUrl to url, start
   * this.track(this.watchLink(linkToken, signal)) without awaiting it, and resolve with this.state().
   */
  async connect(): Promise<BankState> {
    if (this.setup) throw new BankError(this.setup, 409);
    if (this.status !== "idle") throw new BankError(BUSY_MESSAGE, 409);

    this.status = "connecting";
    this.error = null;
    this.linkUrl = null;
    this.linkAbort = new AbortController();

    const linkPromise = this.track(
      this.client!.createLink(this.linkAbort.signal)
    );

    let linkResult: { linkToken: string; url: string };
    try {
      linkResult = await linkPromise;
    } catch (error) {
      if (this.linkAbort!.signal.aborted) return this.state();
      this.status = "idle";
      throw new BankError(bankErrorMessage(error), 502);
    }

    if (this.linkAbort!.signal.aborted) return this.state();

    this.linkUrl = linkResult.url;
    this.track(this.watchLink(linkResult.linkToken, this.linkAbort!.signal));

    return this.state();
  }
  // FACTORY:END banks-connect
  // FACTORY:BEGIN banks-finish-link
  /**
   * The user finished on Plaid's page. Before the first await: status "syncing", linkUrl null, error
   * null (so cancel() no longer does anything). Then exchange result.publicToken (with
   * this.closing.signal); make the item { itemId, accessToken, institutionId, institution } and save
   * [...this.items, item] with writeDataFile(this.configDir, PLAID_ITEMS_FILE, ...), and only after
   * the write set this.items. If the exchange or the write fails: this.endConnect(
   * bankErrorMessage(error)) (null instead if closing) and return. Then sync the new bank:
   * done = await this.syncOne(item); while !done, fewer than HISTORY_REPEATS repeats so far and not
   * closing: await this.wait(HISTORY_WAIT_MS, this.closing.signal), stop if closing, and syncOne
   * again (a failed sync is repeated too). Finally status "idle". Never rejects.
   */
  private async finishLink(result: LinkDone): Promise<void> {
    this.status = "syncing";
    this.linkUrl = null;
    this.error = null;

    let item: PlaidItem;
    try {
      const exchangeResult = await this.client!.exchange(result.publicToken, this.closing.signal);
      item = {
        itemId: exchangeResult.itemId,
        accessToken: exchangeResult.accessToken,
        institutionId: result.institutionId,
        institution: result.institution,
      };
      await writeDataFile(this.configDir, PLAID_ITEMS_FILE, [...this.items, item]);
      this.items = [...this.items, item];
    } catch (error) {
      if (!this.closing.signal.aborted) {
        this.endConnect(bankErrorMessage(error));
      } else {
        this.endConnect(null);
      }
      return;
    }

    let done = false;
    let repeats = 0;
    do {
      done = await this.syncOne(item);
      if (!done && repeats < HISTORY_REPEATS && !this.closing.signal.aborted) {
        await this.wait(HISTORY_WAIT_MS, this.closing.signal);
        if (this.closing.signal.aborted) break;
        repeats++;
      }
    } while (!done && repeats < HISTORY_REPEATS);

    this.status = "idle";
  }
  // FACTORY:END banks-finish-link
  // FACTORY:BEGIN banks-close
  /**
   * Sets this.closed, aborts this.closing and this.linkAbort (if any), then waits until every tracked
   * promise has settled (Promise.allSettled of this.running). A started write is therefore finished.
   * Never rejects; calling it twice is fine.
   */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.closing.abort();
    this.linkAbort?.abort();

    await Promise.allSettled(this.running);
  }
  // FACTORY:END banks-close
```

## Diagnosis and fixes (with the output seen)

Tests:
- "a cancelled connect does not disturb the next one": after cancel() and a new connect(), the old connect() reads this.linkAbort, which now belongs to the new attempt.
- "stops repeating after 12 times": expected 13 syncs, got 12.
1. connect: keep `const abort = new AbortController(); this.linkAbort = abort;` and use only `abort.signal` afterwards (createLink, the aborted checks, watchLink).
2. finishLink: after the first syncOne there must be up to HISTORY_REPEATS (12) MORE syncs: `let done = await this.syncOne(item); for (let i = 0; !done && i < HISTORY_REPEATS && !this.closing.signal.aborted; i++) { await this.wait(HISTORY_WAIT_MS, this.closing.signal); if (this.closing.signal.aborted) break; done = await this.syncOne(item); }` then status "idle".
3. close: remove the `if (this.closed) return;` early return, so a second call also waits for the tracked work.

## Context

Fields: linkAbort: AbortController | null; closing: AbortController; closed: boolean; running: Set<Promise<unknown>>.

## Tests

packages/server/src/banks.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
