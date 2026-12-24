target: packages/server/src/banks.ts
markers: banks-connect, banks-sync, banks-close, banks-watch-link

## Functions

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
    throw new Error("not implemented");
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
    throw new Error("not implemented");
  }
  // FACTORY:END banks-sync

  // FACTORY:BEGIN banks-close
  /**
   * Sets this.closed, aborts this.closing and this.linkAbort (if any), then waits until every tracked
   * promise has settled (Promise.allSettled of this.running). A started write is therefore finished.
   * Never rejects; calling it twice is fine.
   */
  async close(): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-close

  // FACTORY:BEGIN banks-watch-link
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
    throw new Error("not implemented");
  }
  // FACTORY:END banks-watch-link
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
