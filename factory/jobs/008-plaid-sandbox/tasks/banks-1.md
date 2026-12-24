target: packages/server/src/banks.ts
markers: bank-error-message, delay, create-banks, banks-state, banks-track, banks-end-connect, banks-cancel

## Functions

```ts
// FACTORY:BEGIN bank-error-message
/**
 * What to tell the user about a failure. A PlaidError by code:
 * "UNREACHABLE": "Couldn't reach Plaid. Try again."
 * "INVALID_API_KEYS": "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."
 * "ITEM_LOGIN_REQUIRED": "This bank needs a new sign-in, which the app can't do yet."
 * any other code or null: "Plaid couldn't complete the request. Try again later."
 * A DataFileError: its message. Anything else: "Couldn't save the bank's data."
 */
export function bankErrorMessage(error: unknown): string {
  throw new Error("not implemented");
}
// FACTORY:END bank-error-message

// FACTORY:BEGIN delay
/**
 * Resolves (never rejects) after `ms` milliseconds (setTimeout), or at once when `signal` is or
 * becomes aborted, clearing the timer. Removes its abort listener when the timer fires.
 */
export function delay(ms: number, signal: AbortSignal): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END delay

// FACTORY:BEGIN create-banks
/**
 * Reads PLAID_ITEMS_FILE from options.configDir and SYNC_STATE_FILE from options.dir, and returns
 * new BankManager(options, items, syncStates) (with options.setup as given). If either read rejects
 * with a DataFileError, its message becomes the setup message (new options object), that list is
 * [] and the damaged file is never written (every write is refused by setup). Other errors reject.
 * Makes no request.
 */
export async function createBanks(options: BanksOptions): Promise<Banks> {
  throw new Error("not implemented");
}
// FACTORY:END create-banks

  // FACTORY:BEGIN banks-state
  /**
   * A fresh copy of what the dashboard may see: { status, setup, linkUrl, banks, error }. banks is one
   * per this.items, in order: { id: itemId, name: institution, syncedAt and skippedAccounts from the
   * this.syncStates entry with that itemId (null and 0 if none), error: this.errors.get(itemId) ??
   * null }. Never contains an access token, link token or public token.
   */
  state(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-state

  // FACTORY:BEGIN banks-track
  /**
   * Keeps `work` in this.running until it settles, so close() can wait for it, and returns `work`
   * itself. Adds no unhandled rejection (the derived promise used for removal must catch).
   */
  private track<T>(work: Promise<T>): Promise<T> {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-track

  // FACTORY:BEGIN banks-end-connect
  /**
   * Ends a connect attempt: status "idle", linkUrl null, error = `error`.
   */
  private endConnect(error: string | null): void {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-end-connect

  // FACTORY:BEGIN banks-cancel
  /**
   * Only when status is "connecting": aborts this.linkAbort, sets status "idle", linkUrl null and
   * error null. In every other status does nothing. Returns this.state().
   */
  cancel(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-cancel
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
