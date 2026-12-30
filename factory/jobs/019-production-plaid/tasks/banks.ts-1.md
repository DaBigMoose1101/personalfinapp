target: packages/server/src/banks.ts
markers: bank-state, slot-use

IMPORTANT: your context is small. Do NOT read packages/server/src/banks.ts or banks.test.ts in full. Everything you need is below; write the functions right away with write_function.

## Functions
```ts
  // FACTORY:BEGIN bank-state
  /**
   * A fresh copy of what the dashboard may see:
   * { status, setup, linkUrl, signInBankId: this.signInBankId, banks, error, slots:
   * this.slotUse() }. banks is one per this.items, in order: { id: itemId, name: institution,
   * syncedAt and skippedAccounts from the this.syncStates entry with that itemId (null and 0 if
   * none), error: this.errors.get(itemId) ?? null, needsSignIn: this.needSignIn.has(itemId) }.
   * Never contains an access token, link token or public token.
   */
  state(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END bank-state
  // FACTORY:BEGIN slot-use
  /**
   * null when this.slotsFile is null. Else a new { used, limit: SLOT_LIMIT } (limit typed as 10),
   * where used is the larger of this.slots.length and this.items.length. Reads no file.
   */
  private slotUse(): SlotUse | null {
    throw new Error("not implemented");
  }
  // FACTORY:END slot-use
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

The previous version of `bank-state` (before this change; adapt it to the new doc comment above):
```ts
  /**
   * A fresh copy of what the dashboard may see:
   * { status, setup, linkUrl, signInBankId: this.signInBankId, banks, error }. banks is one per
   * this.items, in order: { id: itemId, name: institution, syncedAt and skippedAccounts from the
   * this.syncStates entry with that itemId (null and 0 if none), error: this.errors.get(itemId) ??
   * null, needsSignIn: this.needSignIn.has(itemId) }. Never contains an access token, link token or
   * public token.
   */
  state(): BankState {
    const banks = this.items.map((item) => {
      const syncState = this.syncStates.find((s) => s.itemId === item.itemId);
      return {
        id: item.itemId,
        name: item.institution,
        syncedAt: syncState?.syncedAt ?? null,
        skippedAccounts: syncState?.skippedAccounts ?? 0,
        error: this.errors.get(item.itemId) ?? null,
        needsSignIn: this.needSignIn.has(item.itemId),
      };
    });

    return {
      status: this.status,
      setup: this.setup,
      linkUrl: this.linkUrl,
      signInBankId: this.signInBankId,
      banks,
      error: this.error,
    };
  }
```

## Tests
packages/server/src/banks.test.ts (createBanks, connection slots)

## Constraints
- No new functions, methods, imports or exports.
- Strict TypeScript with noUncheckedIndexedAccess. Class methods keep their signatures.
