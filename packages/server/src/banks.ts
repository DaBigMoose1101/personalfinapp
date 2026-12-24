// The connected banks: connecting through Plaid Hosted Link, syncing, and what the dashboard sees.
import type { BankState } from "@finapp/shared/banks";
import { applyBankUpdate, fetchBank, SYNC_STATE_FILE, type SyncState } from "./bank-sync.ts";
import { PlaidError, type LinkResult, type PlaidClient } from "./plaid-client.ts";
import { PLAID_ITEMS_FILE, type PlaidItem } from "./plaid-files.ts";
import { DataFileError, readDataFile, writeDataFile } from "./storage.ts";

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

  // FACTORY:BEGIN banks-cancel
  /**
   * Only when status is "connecting": aborts this.linkAbort, sets status "idle", linkUrl null and
   * error null. In every other status does nothing. Returns this.state().
   */
  cancel(): BankState {
    throw new Error("not implemented");
  }
  // FACTORY:END banks-cancel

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
}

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
