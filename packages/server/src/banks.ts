// The connected banks: connecting through Plaid Hosted Link, syncing, and what the dashboard sees.
import type { BankState } from "@finapp/shared/banks";
import { applyBankUpdate, fetchBank, SYNC_STATE_FILE, type SyncState } from "./bank-sync.ts";
import { PlaidError, type LinkResult, type PlaidClient } from "./plaid-client.ts";
import { PLAID_ITEMS_FILE, type PlaidItem } from "./plaid-files.ts";
import { DataFileError, readDataFile, writeDataFile } from "./storage.ts";

export const BUSY_MESSAGE = "The app is already working on your banks. Wait until it finishes.";
export const NOT_CONNECTED_MESSAGE = "The bank wasn't connected.";
export const ALREADY_CONNECTED_MESSAGE = "That bank is already connected.";
export const UNKNOWN_BANK_MESSAGE = "That bank isn't connected.";
export const NO_SIGN_IN_NEEDED_MESSAGE = "That bank doesn't need a new sign-in.";
export const SIGN_IN_UNFINISHED_MESSAGE = "The sign-in wasn't finished. Try again.";

export const LINK_CHECK_MS = 2000;
export const LINK_TIMEOUT_MS = 30 * 60 * 1000;
export const HISTORY_WAIT_MS = 5000;
/** How often a new bank's first sync is repeated while its history is incomplete. */
export const HISTORY_REPEATS = 12;
export const REFRESH_WAIT_MS = 3000;

export class BankError extends Error {
  override name = "BankError";
  status: 404 | 409 | 502;
  constructor(message: string, status: 404 | 409 | 502) {
    super(message);
    this.status = status;
  }
}

export type Banks = {
  state(): BankState;
  connect(): Promise<BankState>;
  signIn(bankId: string): Promise<BankState>;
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

/**
 * What to tell the user about a failure. A PlaidError by code:
 * "UNREACHABLE": "Couldn't reach Plaid. Try again."
 * "INVALID_API_KEYS": "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."
 * "ITEM_LOGIN_REQUIRED": "This bank needs a new sign-in."
 * any other code or null: "Plaid couldn't complete the request. Try again later."
 * A DataFileError: its message. Anything else: "Couldn't save the bank's data."
 */
export function bankErrorMessage(error: unknown): string {
  if (error instanceof PlaidError) {
    switch (error.code) {
      case "UNREACHABLE":
        return "Couldn't reach Plaid. Try again.";
      case "INVALID_API_KEYS":
        return "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app.";
      case "ITEM_LOGIN_REQUIRED":
        return "This bank needs a new sign-in.";
      default:
        return "Plaid couldn't complete the request. Try again later.";
    }
  }
  if (error instanceof DataFileError) {
    return error.message;
  }
  return "Couldn't save the bank's data.";
}

/**
 * Resolves (never rejects) after `ms` milliseconds (setTimeout), or at once when `signal` is or
 * becomes aborted, clearing the timer. Removes its abort listener when the timer fires.
 */
export function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve) => {
    const abortHandler = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abortHandler);
      resolve();
    };

    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abortHandler);
      resolve();
    }, ms);

    if (signal.aborted) {
      clearTimeout(timer);
      resolve();
      return;
    }

    signal.addEventListener("abort", abortHandler);
  });
}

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

  // FACTORY:BEGIN bank-state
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
  // FACTORY:END bank-state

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
    if (this.closed || this.status !== "idle") throw new BankError(BUSY_MESSAGE, 409);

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

  // FACTORY:BEGIN bank-sign-in
  /**
   * Starts renewing one bank's sign-in on Plaid's page (bankId is its itemId). It is async, so every
   * throw rejects. Checks, in this order:
   * 1. this.setup set: BankError(this.setup, 409). this.closed: BankError(BUSY_MESSAGE, 409).
   * 2. status "connecting", this.signInBankId === bankId and this.linkUrl !== null: resolve with
   *    this.state() and make no new link.
   * 3. status not "idle": BankError(BUSY_MESSAGE, 409).
   * 4. no item with itemId === bankId: BankError(UNKNOWN_BANK_MESSAGE, 404). !this.needSignIn.has(
   *    bankId): BankError(NO_SIGN_IN_NEEDED_MESSAGE, 409).
   * 5. Otherwise like connect(). Before the first await: status "connecting", this.signInBankId =
   *    bankId, error null, linkUrl null, this.linkAbort = a new AbortController. Then
   *    this.client!.createSignInLink(item.accessToken, abort.signal), passed through this.track. If the
   *    signal was aborted meanwhile (cancel or close), resolve with this.state() and start nothing,
   *    whether the call failed or not (but leave this.signInBankId null if close() aborted it, with
   *    status "idle"). If it fails: status "idle", signInBankId null, and throw
   *    BankError(bankErrorMessage(error), 502). Else set linkUrl to url, start
   *    this.track(this.watchSignIn(item, linkToken, abort.signal)) without awaiting it, and resolve
   *    with this.state().
   */
  async signIn(bankId: string): Promise<BankState> {
    if (this.setup) throw new BankError(this.setup, 409);
    if (this.closed) throw new BankError(BUSY_MESSAGE, 409);

    if (this.status === "connecting" && this.signInBankId === bankId && this.linkUrl !== null) {
      return this.state();
    }

    if (this.status !== "idle") throw new BankError(BUSY_MESSAGE, 409);

    const item = this.items.find((i) => i.itemId === bankId);
    if (!item) throw new BankError(UNKNOWN_BANK_MESSAGE, 404);
    if (!this.needSignIn.has(bankId)) throw new BankError(NO_SIGN_IN_NEEDED_MESSAGE, 409);

    this.status = "connecting";
    this.signInBankId = bankId;
    this.error = null;
    this.linkUrl = null;
    const abort = new AbortController();
    this.linkAbort = abort;

    let linkResult: { linkToken: string; url: string };
    try {
      linkResult = await this.track(
        this.client!.createSignInLink(item.accessToken, abort.signal)
      );
    } catch (error) {
      if (abort.signal.aborted) {
        if (this.closing.signal.aborted) {
          this.status = "idle";
          this.signInBankId = null;
        }
        return this.state();
      }
      this.status = "idle";
      this.signInBankId = null;
      throw new BankError(bankErrorMessage(error), 502);
    }

    if (abort.signal.aborted) {
      if (this.closing.signal.aborted) {
        this.status = "idle";
        this.signInBankId = null;
      }
      return this.state();
    }

    this.linkUrl = linkResult.url;
    this.track(this.watchSignIn(item, linkResult.linkToken, abort.signal));

    return this.state();
  }
  // FACTORY:END bank-sign-in

  // FACTORY:BEGIN bank-cancel
  /**
   * Only when status is "connecting": aborts this.linkAbort, sets linkAbort null, status "idle",
   * linkUrl null, signInBankId null and error null. In every other status does nothing. A bank stays
   * marked as needing a sign-in. Returns this.state().
   */
  cancel(): BankState {
    if (this.status !== "connecting") {
      return this.state();
    }
    this.linkAbort?.abort();
    this.linkAbort = null;
    this.status = "idle";
    this.linkUrl = null;
    this.signInBankId = null;
    this.error = null;
    return this.state();
  }
  // FACTORY:END bank-cancel

  /**
   * Throws (synchronously) BankError(this.setup, 409) while setup is set, and
   * BankError(BUSY_MESSAGE, 409) unless status is "idle" (also after close()). With no items, returns
   * this.state() and changes nothing. Else sets status "syncing" and error null, starts
   * this.track(this.syncAll(options.refresh)) without awaiting it, and returns this.state().
   */
  sync(options: { refresh: boolean }): BankState {
    if (this.setup) throw new BankError(this.setup, 409);
    if (this.closed || this.status !== "idle") throw new BankError(BUSY_MESSAGE, 409);

    if (this.items.length === 0) return this.state();

    this.status = "syncing";
    this.error = null;
    this.track(this.syncAll(options.refresh));

    return this.state();
  }

  /**
   * Sets this.closed, aborts this.closing and this.linkAbort (if any), then waits until every tracked
   * promise has settled (Promise.allSettled of this.running). A started write is therefore finished.
   * Never rejects; calling it twice is fine.
   */
  async close(): Promise<void> {
    this.closed = true;
    this.closing.abort();
    this.linkAbort?.abort();

    await Promise.allSettled(this.running);
  }

  /**
   * Keeps `work` in this.running until it settles, so close() can wait for it, and returns `work`
   * itself. Adds no unhandled rejection (the derived promise used for removal must catch).
   */
  private track<T>(work: Promise<T>): Promise<T> {
    this.running.add(work);
    work.then(
      () => this.running.delete(work),
      () => this.running.delete(work)
    );
    return work;
  }

  // FACTORY:BEGIN end-connect
  /**
   * Ends a connect or sign-in attempt: status "idle", linkUrl null, signInBankId null,
   * error = `error`.
   */
  private endConnect(error: string | null): void {
    this.status = "idle";
    this.linkUrl = null;
    this.signInBankId = null;
    this.error = error;
  }
  // FACTORY:END end-connect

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

  // FACTORY:BEGIN watch-sign-in
  /**
   * Waits for the user to finish signing in again on Plaid's page. Never rejects. Follows watchLink:
   * start = this.now(). Loop: await this.wait(LINK_CHECK_MS, signal); return if signal.aborted;
   * result = this.client!.linkResult(linkToken, signal); return if signal.aborted (also after a
   * failure).
   * - it failed with a PlaidError of code "UNREACHABLE": keep looping (subject to the time limit);
   * - it failed otherwise: this.endConnect(bankErrorMessage(error)); return;
   * - "done" or "ended" (treated alike): await this.finishSignIn(item); return. The public token is
   *   never exchanged, institutions are never compared and the items file is never written;
   * - "waiting" or UNREACHABLE: if this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS,
   *   this.endConnect(SIGN_IN_UNFINISHED_MESSAGE); return.
   */
  private async watchSignIn(item: PlaidItem, linkToken: string, signal: AbortSignal): Promise<void> {
    const start = this.now();

    while (true) {
      await this.wait(LINK_CHECK_MS, signal);
      if (signal.aborted) return;

      let result: LinkResult;
      try {
        result = await this.client!.linkResult(linkToken, signal);
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof PlaidError && error.code === "UNREACHABLE") {
          if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
            this.endConnect(SIGN_IN_UNFINISHED_MESSAGE);
            return;
          }
          continue;
        }
        this.endConnect(bankErrorMessage(error));
        return;
      }

      if (signal.aborted) return;

      if (result.status === "done" || result.status === "ended") {
        await this.finishSignIn(item);
        return;
      }

      // result.status === "waiting"
      if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
        this.endConnect(SIGN_IN_UNFINISHED_MESSAGE);
        return;
      }
    }
  }
  // FACTORY:END watch-sign-in

  // FACTORY:BEGIN finish-sign-in
  /**
   * Plaid's page is finished; a sync decides whether it worked. Never rejects. Before the first
   * await: status "syncing", linkUrl null, signInBankId null, error null. Then await
   * this.syncOne(item) once. Then this.endConnect(SIGN_IN_UNFINISHED_MESSAGE) if
   * this.needSignIn.has(item.itemId), else this.endConnect(null).
   */
  private async finishSignIn(item: PlaidItem): Promise<void> {
    this.status = "syncing";
    this.linkUrl = null;
    this.signInBankId = null;
    this.error = null;

    await this.syncOne(item);

    if (this.needSignIn.has(item.itemId)) {
      this.endConnect(SIGN_IN_UNFINISHED_MESSAGE);
    } else {
      this.endConnect(null);
    }
  }
  // FACTORY:END finish-sign-in

  // FACTORY:BEGIN sync-one
  /**
   * Syncs one bank and returns whether its history is complete. Never rejects. In a try:
   * 1. needed = await this.client!.needsSignIn(item.accessToken, this.closing.signal); if true, throw
   *    new PlaidError("ITEM_LOGIN_REQUIRED") (nothing is fetched).
   * 2. states = readDataFile(this.dir, SYNC_STATE_FILE); cursor = that item's entry's cursor, or null.
   * 3. update = await fetchBank(this.client!, item, cursor, this.closing.signal); if closing, return
   *    false without writing.
   * 4. await applyBankUpdate(this.dir, item.itemId, update, this.now()); this.syncStates =
   *    readDataFile(this.dir, SYNC_STATE_FILE); this.errors.delete(item.itemId);
   *    this.needSignIn.delete(item.itemId); return update.historyComplete.
   * On failure, unless closing: a PlaidError of code "ITEM_LOGIN_REQUIRED" (from any step) does
   * this.needSignIn.add(item.itemId) and this.errors.delete(item.itemId); any other failure does
   * this.errors.set(item.itemId, bankErrorMessage(error)) and leaves this.needSignIn unchanged.
   * Return false. While closing, change nothing and return false.
   */
  private async syncOne(item: PlaidItem): Promise<boolean> {
    try {
      const needed = await this.client!.needsSignIn(item.accessToken, this.closing.signal);
      if (needed) {
        throw new PlaidError("ITEM_LOGIN_REQUIRED");
      }

      const states: SyncState[] = await readDataFile(this.dir, SYNC_STATE_FILE);
      const entry = states.find((s) => s.itemId === item.itemId);
      const cursor = entry?.cursor ?? null;

      const update = await fetchBank(this.client!, item, cursor, this.closing.signal);

      if (this.closing.signal.aborted) {
        return false;
      }

      await applyBankUpdate(this.dir, item.itemId, update, this.now());

      this.syncStates = await readDataFile(this.dir, SYNC_STATE_FILE);
      this.errors.delete(item.itemId);
      this.needSignIn.delete(item.itemId);
      return update.historyComplete;
    } catch (error) {
      if (this.closing.signal.aborted) {
        return false;
      }

      if (error instanceof PlaidError && error.code === "ITEM_LOGIN_REQUIRED") {
        this.needSignIn.add(item.itemId);
        this.errors.delete(item.itemId);
      } else {
        this.errors.set(item.itemId, bankErrorMessage(error));
      }
      return false;
    }
  }
  // FACTORY:END sync-one

  /**
   * The work behind sync(). With `refresh`: for each item in turn, await this.client!.refresh(
   * item.accessToken, this.closing.signal), ignoring failures (stop if closing); then
   * await this.wait(REFRESH_WAIT_MS, this.closing.signal). Then syncOne each item one after another
   * (one failure doesn't stop the rest), stopping if closing. Finally status "idle". Never rejects.
   */
  private async syncAll(refresh: boolean): Promise<void> {
    if (refresh) {
      for (const item of this.items) {
        if (this.closing.signal.aborted) break;
        try {
          await this.client!.refresh(item.accessToken, this.closing.signal);
        } catch {
          // ignore failures
        }
      }
      if (!this.closing.signal.aborted) {
        await this.wait(REFRESH_WAIT_MS, this.closing.signal);
      }
    }

    for (const item of this.items) {
      if (this.closing.signal.aborted) break;
      await this.syncOne(item);
    }

    this.status = "idle";
  }
}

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
