target: packages/server/src/banks.ts
markers: banks-finish-link, banks-sync-one, banks-sync-all

## Functions

```ts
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
    throw new Error("not implemented");
  }
  // FACTORY:END banks-finish-link

  // FACTORY:BEGIN banks-sync-one
  /**
   * Syncs one bank and returns whether its history is complete. In a try: states =
   * readDataFile(this.dir, SYNC_STATE_FILE); cursor = that item's entry's cursor, or null;
   * update = fetchBank(this.client!, item, cursor, this.closing.signal); if closing, return false
   * without writing; await applyBankUpdate(this.dir, item.itemId, update, this.now()); then
   * this.syncStates = readDataFile(this.dir, SYNC_STATE_FILE); this.errors.delete(item.itemId);
   * return update.historyComplete. On failure: unless closing,
   * this.errors.set(item.itemId, bankErrorMessage(error)); return false. Never rejects.
   */
  private async syncOne(item: PlaidItem): Promise<boolean> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-sync-one

  // FACTORY:BEGIN banks-sync-all
  /**
   * The work behind sync(). With `refresh`: for each item in turn, await this.client!.refresh(
   * item.accessToken, this.closing.signal), ignoring failures (stop if closing); then
   * await this.wait(REFRESH_WAIT_MS, this.closing.signal). Then syncOne each item one after another
   * (one failure doesn't stop the rest), stopping if closing. Finally status "idle". Never rejects.
   */
  private async syncAll(refresh: boolean): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-sync-all
```

## Context

Signatures used (already imported by the target file):

```ts
// plaid-client.ts
class PlaidError extends Error { code: string | null }
type TransactionPage = { added: PlaidTransaction[]; modified: PlaidTransaction[]; removed: { transaction_id: string }[]; next_cursor: string; has_more: boolean; transactions_update_status?: string | null };
type PlaidClient = {
  createLink(signal): Promise<{ linkToken: string; url: string }>;
  linkResult(linkToken, signal): Promise<LinkResult>;
  exchange(publicToken, signal): Promise<{ itemId: string; accessToken: string }>;
  accounts(accessToken, signal): Promise<PlaidAccount[]>;
  liabilities(accessToken, signal): Promise<PlaidLiabilities>;
  refresh(accessToken, signal): Promise<void>;
  transactionPage(accessToken, cursor: string | null, signal): Promise<TransactionPage>;
};
type LinkResult = { status: "waiting" } | { status: "ended" } | { status: "done"; publicToken: string; institutionId: string | null; institution: string };
// plaid-files.ts
type PlaidItem = { itemId: string; accessToken: string; institutionId: string | null; institution: string };
// storage.ts
readDataFile<T>(dir: string, file: DataFile<T>): Promise<T>
writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void>
listTransactionMonths(dir: string): Promise<string[]>            // ["YYYY-MM"], oldest first
readTransactions(dir: string, month: string): Promise<Transaction[]>
writeTransactions(dir: string, month: string, list: Transaction[]): Promise<void>
class DataFileError extends Error
// queue.ts
enqueue<T>(task: () => Promise<T>): Promise<T>
// @finapp/shared/plaid-map
mapAccount(account: PlaidAccount, institution: string): Account | null
mapTransaction(t: PlaidTransaction): Transaction | null   // { id, accountId, date, amountCents, description, merchant, pending, pendingTransactionId }
mapLiabilities(l: PlaidLiabilities): Liability[]          // { accountId, ... }
moveCategory(detailed: string | null): Category | null
```

```ts
// bank-sync.ts
type SyncState = { itemId: string; cursor: string | null; syncedAt: string | null; accountIds: string[]; skippedAccounts: number };
SYNC_STATE_FILE: DataFile<SyncState[]>
fetchBank(client, item: PlaidItem, cursor: string | null, signal): Promise<BankUpdate>   // BankUpdate has historyComplete: boolean
applyBankUpdate(dir: string, itemId: string, update: BankUpdate, now: Date): Promise<void>
// plaid-files.ts
PLAID_ITEMS_FILE: DataFile<PlaidItem[]>
```

Declarations in the target file:

```ts
export const BUSY_MESSAGE = "The app is already working on your banks. Wait until it finishes.";
export const NOT_CONNECTED_MESSAGE = "The bank wasn't connected.";
export const ALREADY_CONNECTED_MESSAGE = "That bank is already connected.";

export const LINK_CHECK_MS = 2000;
export const LINK_TIMEOUT_MS = 30 * 60 * 1000;
export const HISTORY_WAIT_MS = 5000;
/** How often a new bank's first sync is repeated while its history is incomplete. */
export const HISTORY_REPEATS = 12;
export const REFRESH_WAIT_MS = 3000;

export class BankError extends Error {
  override name = "BankError";
  status: 409 | 502;
  constructor(message: string, status: 409 | 502) {
    super(message);
    this.status = status;
  }
}

export type Banks = {
  state(): BankState;
  connect(): Promise<BankState>;
  cancel(): BankState;
  sync(options: { refresh: boolean }): BankState;
  close(): Promise<void>;
};

export type BanksOptions = {
  client: PlaidClient | null;
  setup: string | null;
  /** The data set directory. */
  dir: string;
  configDir: string;
  now?: () => Date;
  /** Resolves after `ms`, or at once when the signal aborts. Replaced in tests. */
  wait?: (ms: number, signal: AbortSignal) => Promise<void>;
};

type LinkDone = Extract<LinkResult, { status: "done" }>;

class BankManager implements Banks {
  private client: PlaidClient | null;
  private setup: string | null;
  private dir: string;
  private configDir: string;
  private now: () => Date;
  private wait: (ms: number, signal: AbortSignal) => Promise<void>;
  private items: PlaidItem[];
  private syncStates: SyncState[];
  private status: BankState["status"] = "idle";
  private linkUrl: string | null = null;
  private error: string | null = null;
  /** itemId to that bank's last failure. */
  private errors = new Map<string, string>();
  /** Aborted by cancel() and close(): stops one connect attempt. */
  private linkAbort: AbortController | null = null;
  /** Aborted by close(). */
  private closing = new AbortController();
  private closed = false;
  private running = new Set<Promise<unknown>>();

  constructor(options: BanksOptions, items: PlaidItem[], syncStates: SyncState[]) {
    this.client = options.client;
    this.setup = options.setup;
    this.dir = options.dir;
    this.configDir = options.configDir;
    this.now = options.now ?? (() => new Date());
    this.wait = options.wait ?? delay;
    this.items = items;
    this.syncStates = syncStates;
  }

}
```

## Tests

Tests are in packages/server/src/banks.test.ts. Do not read the test files.

## Constraints

Your context window is small. Everything you need is in this brief: do NOT read any file; call write_function for each marker straight away. Only the imports already in the target file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
