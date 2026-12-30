target: packages/server/src/banks.ts
markers: watch-link, finish-link

IMPORTANT: your context is small. Do NOT read packages/server/src/banks.ts or banks.test.ts in full. Everything you need is below; write the functions right away with write_function.

## Functions
```ts
  // FACTORY:BEGIN watch-link
  /**
   * Waits for the user to finish on Plaid's page. start = this.now(). Loop:
   * await this.wait(LINK_CHECK_MS, signal); return if signal.aborted; result =
   * this.client!.linkResult(linkToken, signal); return if signal.aborted (also after a failure).
   * - it failed with a PlaidError of code "UNREACHABLE": keep looping (subject to the time limit);
   * - it failed otherwise: this.endConnect(bankErrorMessage(error)); return;
   * - "ended": this.endConnect(NOT_CONNECTED_MESSAGE); return;
   * - "done": await this.finishLink(result); return. (finishLink also handles a bank that is
   *   already connected.)
   * - "waiting" or UNREACHABLE: if this.now() - start >= LINK_TIMEOUT_MS (milliseconds, from
   *   getTime()), this.endConnect(NOT_CONNECTED_MESSAGE); return.
   * Never rejects.
   */
  private async watchLink(linkToken: string, signal: AbortSignal): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END watch-link
  // FACTORY:BEGIN finish-link
  /**
   * The user finished on Plaid's page. Never rejects. In order:
   * 1. Before the first await: status "syncing", linkUrl null, error null (so cancel() no longer
   *    does anything).
   * 2. recorded = await this.recordSlot(result.institution). This is before any exchange or
   *    comparison. slotError = recorded ? null : SLOT_NOT_RECORDED_MESSAGE.
   * 3. If result.institutionId is not null and an item already has it:
   *    this.endConnect(await this.dropDuplicate(result.publicToken)); return.
   * 4. Exchange result.publicToken (with this.closing.signal). If it fails: this.endConnect(
   *    bankErrorMessage(error)) (slotError instead if closing) and return; removeItem is not called.
   * 5. item = { itemId, accessToken, institutionId, institution }. Save [...this.items, item] with
   *    writeDataFile(this.configDir, this.itemsFile, ...), and only after the write set this.items.
   *    If the write fails: removed = await this.removeFromPlaid(item.accessToken);
   *    this.endConnect(removed ? bankErrorMessage(error) : STILL_HAS_ACCESS_MESSAGE); return.
   * 6. Sync the new bank: done = await this.syncOne(item); while !done, fewer than HISTORY_REPEATS
   *    repeats so far and not closing: await this.wait(HISTORY_WAIT_MS, this.closing.signal), stop
   *    if closing, and syncOne again (a failed sync is repeated too).
   * 7. this.endConnect(slotError).
   */
  private async finishLink(result: LinkDone): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END finish-link
```

## Context
```ts
class BankManager implements Banks {
  private client: PlaidClient | null;
  private setup: string | null;
  private dir: string;
  private configDir: string;
  private now: () => Date;
  private wait: (ms: number, signal: AbortSignal) => Promise<void>;
  private items: PlaidItem[];
  private itemsFile: DataFile<PlaidItem[]>;
  private slotsFile: DataFile<PlaidSlot[]> | null;
  /** The used slots, including any that could not be written. */
  private slots: PlaidSlot[];
  private syncStates: SyncState[];
  private status: BankState["status"] = "idle";
  private linkUrl: string | null = null;
  private error: string | null = null;
  /** itemId to that bank's last failure. */
  private errors = new Map<string, string>();
  /** itemIds of the banks that need a new sign-in. Kept in memory only. */
  private needSignIn = new Set<string>();
  /** The bank whose sign-in is being renewed, only while status is "connecting". */
  private signInBankId: string | null = null;
  /** Aborted by cancel() and close(): stops one connect attempt. */
  private linkAbort: AbortController | null = null;
  /** Aborted by close(). */
  private closing = new AbortController();
  private closed = false;
  private running = new Set<Promise<unknown>>();

// Also in the class (already written):
//   private track<T>(work: Promise<T>): Promise<T>   // close() waits for it
//   private endConnect(error: string | null): void   // status "idle", linkUrl null, signInBankId null, this.error = error
//   private async syncOne(item: PlaidItem): Promise<boolean>  // never rejects; true when history is complete
// At module level: bankErrorMessage(error: unknown): string, ALREADY_CONNECTED_MESSAGE, NOT_CONNECTED_MESSAGE,
//   SLOT_LIMIT = 10, SLOT_NOT_RECORDED_MESSAGE, STILL_HAS_ACCESS_MESSAGE, LINK_CHECK_MS, LINK_TIMEOUT_MS,
//   HISTORY_WAIT_MS, HISTORY_REPEATS, type LinkDone = Extract<LinkResult, { status: "done" }>.
// Imported: checkPrivateFile, PlaidSetupError, plaidItemsFile, plaidSlotsFile, PlaidItem, PlaidSlot (plaid-files.ts);
//   readDataFile, writeDataFile, DataFileError, DataFile (storage.ts); SYNC_STATE_FILE, SyncState (bank-sync.ts);
//   PlaidError, LinkResult, PlaidClient (plaid-client.ts); BankState, SlotUse (@finapp/shared/banks; SlotUse = { used: number; limit: 10 }).
// PlaidClient has exchange(publicToken, signal): Promise<{ itemId; accessToken }> and removeItem(accessToken, signal): Promise<void>.
```

The previous version of `watch-link` (before this change; adapt it to the new doc comment above):
```ts
  /**
   * Waits for the user to finish on Plaid's page. start = this.now(). Loop:
   * await this.wait(LINK_CHECK_MS, signal); return if signal.aborted; result =
   * this.client!.linkResult(linkToken, signal); return if signal.aborted (also after a failure).
   * - it failed with a PlaidError of code "UNREACHABLE": keep looping (subject to the time limit);
   * - it failed otherwise: this.endConnect(bankErrorMessage(error)); return;
   * - "ended": this.endConnect(NOT_CONNECTED_MESSAGE); return;
   * - "done": if institutionId is not null and an item already has it, do not exchange:
   *   this.endConnect(ALREADY_CONNECTED_MESSAGE); return. Else await this.finishLink(result); return.
   * - "waiting" or UNREACHABLE: if this.now() - start >= LINK_TIMEOUT_MS (milliseconds, from
   *   getTime()), this.endConnect(NOT_CONNECTED_MESSAGE); return.
   * Never rejects.
   */
  private async watchLink(linkToken: string, signal: AbortSignal): Promise<void> {
    const start = this.now();

    while (true) {
      await this.wait(LINK_CHECK_MS, signal);
      if (signal.aborted) return;

      let result: LinkResult;
      try {
        result = await this.client!.linkResult(linkToken, signal);
      } catch (error) {
        if (signal.aborted) return;
        if (
          error instanceof PlaidError &&
          error.code === "UNREACHABLE"
        ) {
          if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
            this.endConnect(NOT_CONNECTED_MESSAGE);
            return;
          }
          continue;
        }
        this.endConnect(bankErrorMessage(error));
        return;
      }

      if (signal.aborted) return;

      if (result.status === "waiting") {
        if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
          this.endConnect(NOT_CONNECTED_MESSAGE);
          return;
        }
        continue;
      }

      if (result.status === "ended") {
        this.endConnect(NOT_CONNECTED_MESSAGE);
        return;
      }

      // result.status === "done"
      const done = result as LinkDone;
      if (
        done.institutionId !== null &&
        this.items.some((item) => item.institutionId === done.institutionId)
      ) {
        this.endConnect(ALREADY_CONNECTED_MESSAGE);
        return;
      }

      await this.finishLink(done);
      return;
    }
  }
```

The previous version of `finish-link` (before this change; adapt it to the new doc comment above):
```ts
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

    let done = await this.syncOne(item);
    for (let i = 0; !done && i < HISTORY_REPEATS && !this.closing.signal.aborted; i++) {
      await this.wait(HISTORY_WAIT_MS, this.closing.signal);
      if (this.closing.signal.aborted) break;
      done = await this.syncOne(item);
    }

    this.status = "idle";
  }
```

## Tests
packages/server/src/banks.test.ts (connect, connection slots, removing an Item that isn't kept)

## Constraints
- No new functions, methods, imports or exports.
- Strict TypeScript with noUncheckedIndexedAccess. Class methods keep their signatures.
