target: packages/server/src/banks.ts
markers: record-slot, remove-from-plaid, drop-duplicate

IMPORTANT: your context is small. Do NOT read packages/server/src/banks.ts or banks.test.ts in full. Everything you need is below; write the functions right away with write_function.

## Functions
```ts
  // FACTORY:BEGIN record-slot
  /**
   * Records that one slot was used. Never rejects. Resolves true when there is nothing to record
   * (this.slotsFile null) or the write succeeded, else false.
   * slot = { usedAt: this.now().toISOString(), institution }. In a try:
   * stored = await readDataFile(this.configDir, this.slotsFile); base = stored when
   * stored.length >= this.slots.length, else this.slots (so the file is only ever appended to);
   * this.slots = [...base, slot]; await writeDataFile(this.configDir, this.slotsFile, this.slots).
   * If the read fails, write nothing (a damaged file is never overwritten). On any failure the
   * slot must still be in this.slots exactly once, so it is counted in memory; resolve false.
   */
  private async recordSlot(institution: string): Promise<boolean> {
    throw new Error("not implemented");
  }
  // FACTORY:END record-slot
  // FACTORY:BEGIN remove-from-plaid
  /**
   * Asks Plaid to remove an Item that the app will not keep. Never rejects. Awaits
   * this.client!.removeItem(accessToken, signal) with the signal of a new AbortController that
   * nothing aborts (NOT this.closing.signal: close() must not cancel it). Resolves true on
   * success and false on any failure. Logs nothing.
   */
  private async removeFromPlaid(accessToken: string): Promise<boolean> {
    throw new Error("not implemented");
  }
  // FACTORY:END remove-from-plaid
  // FACTORY:BEGIN drop-duplicate
  /**
   * The user connected a bank that is already connected: get its token only to remove it. Never
   * rejects, saves nothing and leaves this.items alone. exchange =
   * this.client!.exchange(publicToken, signal) with the signal of a new AbortController that
   * nothing aborts, then await this.removeFromPlaid(accessToken). Resolves with the message to
   * show: ALREADY_CONNECTED_MESSAGE when both worked, STILL_HAS_ACCESS_MESSAGE when the exchange
   * or the removal failed.
   */
  private async dropDuplicate(publicToken: string): Promise<string> {
    throw new Error("not implemented");
  }
  // FACTORY:END drop-duplicate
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

## Tests
packages/server/src/banks.test.ts (connection slots, removing an Item that isn't kept)

## Constraints
- No new functions, methods, imports or exports.
- Strict TypeScript with noUncheckedIndexedAccess. Class methods keep their signatures.
