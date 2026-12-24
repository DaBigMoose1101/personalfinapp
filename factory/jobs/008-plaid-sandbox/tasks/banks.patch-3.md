target: packages/server/src/banks.ts
markers: banks-connect, banks-sync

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
    const abort = new AbortController();
    this.linkAbort = abort;

    const linkPromise = this.track(
      this.client!.createLink(abort.signal)
    );

    let linkResult: { linkToken: string; url: string };
    try {
      linkResult = await linkPromise;
    } catch (error) {
      if (abort.signal.aborted) return this.state();
      this.status = "idle";
      throw new BankError(bankErrorMessage(error), 502);
    }

    if (abort.signal.aborted) return this.state();

    this.linkUrl = linkResult.url;
    this.track(this.watchLink(linkResult.linkToken, abort.signal));

    return this.state();
  }
  // FACTORY:END banks-connect
  // FACTORY:BEGIN banks-sync
  /**
   * Throws (synchronously) BankError(this.setup, 409) while setup is set, and
   * BankError(BUSY_MESSAGE, 409) unless status is "idle" (also after close()). With no items, returns
   * this.state() and changes nothing. Else sets status "syncing" and error null, starts
   * this.track(this.syncAll(options.refresh)) without awaiting it, and returns this.state().
   */
  sync(options: { refresh: boolean }): BankState {
    if (this.setup) throw new BankError(this.setup, 409);
    if (this.status !== "idle") throw new BankError(BUSY_MESSAGE, 409);

    if (this.items.length === 0) return this.state();

    this.status = "syncing";
    this.error = null;
    this.track(this.syncAll(options.refresh));

    return this.state();
  }
  // FACTORY:END banks-sync
```

## Diagnosis and fixes (with the output seen)

Test "close > ... refuses work afterwards": `expected undefined to be 409`.
1. In both connect and sync, right after the setup check, throw BankError(BUSY_MESSAGE, 409) when `this.closed` or status is not "idle": `if (this.closed || this.status !== "idle")`.

## Context

The class has `private closed: boolean`, set by close().

## Tests

packages/server/src/banks.test.ts. Do not read it.

## Constraints

Do NOT read any file; call write_function for each marker straight away. Keep signatures and doc comments.
