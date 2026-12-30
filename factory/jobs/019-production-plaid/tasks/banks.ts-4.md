target: packages/server/src/banks.ts
markers: create-banks

IMPORTANT: your context is small. Do NOT read packages/server/src/banks.ts or banks.test.ts in full. Everything you need is below; write the functions right away with write_function.

## Functions
```ts
// FACTORY:BEGIN create-banks
/**
 * Reads the stored banks, slots and sync state and returns new BankManager(options, items,
 * syncStates, slots), with options.setup replaced by the setup message if a file is unusable.
 * setup starts as options.setup. In this order, each in its own try:
 * - items: await checkPrivateFile(options.configDir, options.itemsFile), then
 *   readDataFile(options.configDir, plaidItemsFile(options.itemsFile));
 * - slots, only when options.slotsFile is not null: the same with options.slotsFile and
 *   plaidSlotsFile;
 * - sync state: readDataFile(options.dir, SYNC_STATE_FILE) (no permission check).
 * A PlaidSetupError or DataFileError from a try makes its message the setup message and leaves
 * that list [] (a damaged or exposed file is never written: every write is refused by setup).
 * A file that failed its check is not read. Other errors reject. Makes no request.
 */
export async function createBanks(options: BanksOptions): Promise<Banks> {
  throw new Error("not implemented");
}
// FACTORY:END create-banks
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

The previous version of `create-banks` (before this change; adapt it to the new doc comment above):
```ts
/**
 * Reads PLAID_ITEMS_FILE from options.configDir and SYNC_STATE_FILE from options.dir, and returns
 * new BankManager(options, items, syncStates) (with options.setup as given). If either read rejects
 * with a DataFileError, its message becomes the setup message (new options object), that list is
 * [] and the damaged file is never written (every write is refused by setup). Other errors reject.
 * Makes no request.
 */
export async function createBanks(options: BanksOptions): Promise<Banks> {
  let items: PlaidItem[] = [];
  let syncStates: SyncState[] = [];
  let setup: string | null = options.setup;

  try {
    items = await readDataFile(options.configDir, PLAID_ITEMS_FILE);
  } catch (error) {
    if (error instanceof DataFileError) {
      setup = bankErrorMessage(error);
      items = [];
    } else {
      throw error;
    }
  }

  try {
    syncStates = await readDataFile(options.dir, SYNC_STATE_FILE);
  } catch (error) {
    if (error instanceof DataFileError) {
      setup = bankErrorMessage(error);
      syncStates = [];
    } else {
      throw error;
    }
  }

  return new BankManager({ ...options, setup }, items, syncStates);
}
```

## Tests
packages/server/src/banks.test.ts (createBanks, unusable secret files)

## Constraints
- No new functions, methods, imports or exports.
- Strict TypeScript with noUncheckedIndexedAccess. Class methods keep their signatures.
