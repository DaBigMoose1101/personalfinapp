// The connected banks: connecting through Plaid Hosted Link, syncing, and what the dashboard sees.
import type { BankState, SlotUse } from "@finapp/shared/banks";
import { applyBankUpdate, fetchBank, SYNC_STATE_FILE, type SyncState } from "./bank-sync.ts";
import { PlaidError, type LinkResult, type PlaidClient } from "./plaid-client.ts";
import {
  checkPrivateFile,
  PlaidSetupError,
  plaidItemsFile,
  plaidSlotsFile,
  type PlaidItem,
  type PlaidSlot,
} from "./plaid-files.ts";
import { DataFileError, readDataFile, writeDataFile, type DataFile } from "./storage.ts";

export const BUSY_MESSAGE = "The app is already working on your banks. Wait until it finishes.";
export const NOT_CONNECTED_MESSAGE = "The bank wasn't connected.";
export const ALREADY_CONNECTED_MESSAGE = "That bank is already connected.";
export const UNKNOWN_BANK_MESSAGE = "That bank isn't connected.";
export const NO_SIGN_IN_NEEDED_MESSAGE = "That bank doesn't need a new sign-in.";
export const SIGN_IN_UNFINISHED_MESSAGE = "The sign-in wasn't finished. Try again.";
export const SLOT_NOT_RECORDED_MESSAGE = "The bank was connected, but its connection slot couldn't be recorded.";
export const STILL_HAS_ACCESS_MESSAGE = "Plaid may still have access to this bank. Remove it at my.plaid.com.";
/** The production Items of Plaid's Trial plan. Removing one does not free its slot. */
export const SLOT_LIMIT = 10;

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
  /** The name of this set's items file in configDir. */
  itemsFile: string;
  /** The name of the slots file in configDir, or null where slots are not counted. */
  slotsFile: string | null;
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

  constructor(options: BanksOptions, items: PlaidItem[], syncStates: SyncState[], slots: PlaidSlot[]) {
    this.client = options.client;
    this.setup = options.setup;
    this.dir = options.dir;
    this.configDir = options.configDir;
    this.now = options.now ?? (() => new Date());
    this.wait = options.wait ?? delay;
    this.items = items;
    this.syncStates = syncStates;
    this.itemsFile = plaidItemsFile(options.itemsFile);
    this.slotsFile = options.slotsFile === null ? null : plaidSlotsFile(options.slotsFile);
    this.slots = slots;
  }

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
      slots: this.slotUse(),
    };
  }
  // FACTORY:END bank-state

  // FACTORY:BEGIN slot-use
  /**
   * null when this.slotsFile is null. Else a new { used, limit: SLOT_LIMIT } (limit typed as 10),
   * where used is the larger of this.slots.length and this.items.length. Reads no file.
   */
  private slotUse(): SlotUse | null {
    if (this.slotsFile === null) {
      return null;
    }
    return {
      used: Math.max(this.slots.length, this.items.length),
      limit: SLOT_LIMIT,
    };
  }
  // FACTORY:END slot-use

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
    if (!this.slotsFile) {
      return true;
    }
    const slot = { usedAt: this.now().toISOString(), institution };
    let base = this.slots;
    let readFailed = false;
    try {
      const stored = await readDataFile(this.configDir, this.slotsFile);
      if (stored.length >= base.length) {
        base = stored;
      }
    } catch {
      readFailed = true;
    }

    this.slots = [...base, slot];

    if (readFailed) {
      return false;
    }

    try {
      await writeDataFile(this.configDir, this.slotsFile, this.slots);
      return true;
    } catch {
      return false;
    }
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
    const controller = new AbortController();
    try {
      await this.client!.removeItem(accessToken, controller.signal);
      return true;
    } catch {
      return false;
    }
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
    const controller = new AbortController();
    try {
      const { accessToken } = await this.client!.exchange(publicToken, controller.signal);
      const removed = await this.removeFromPlaid(accessToken);
      if (removed) {
        return ALREADY_CONNECTED_MESSAGE;
      }
    } catch {
      // exchange failed
    }
    return STILL_HAS_ACCESS_MESSAGE;
  }
  // FACTORY:END drop-duplicate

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
            this.endConnect(NOT_CONNECTED_MESSAGE);
            return;
          }
          continue;
        }
        this.endConnect(bankErrorMessage(error));
        return;
      }

      if (signal.aborted) return;

      if (result.status === "ended") {
        this.endConnect(NOT_CONNECTED_MESSAGE);
        return;
      }

      if (result.status === "done") {
        await this.finishLink(result);
        return;
      }

      // result.status === "waiting"
      if (this.now().getTime() - start.getTime() >= LINK_TIMEOUT_MS) {
        this.endConnect(NOT_CONNECTED_MESSAGE);
        return;
      }
    }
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
    this.status = "syncing";
    this.linkUrl = null;
    this.error = null;

    const recorded = await this.recordSlot(result.institution);
    let slotError: string | null = recorded ? null : SLOT_NOT_RECORDED_MESSAGE;

    if (
      result.institutionId !== null &&
      this.items.some((item) => item.institutionId === result.institutionId)
    ) {
      this.endConnect(await this.dropDuplicate(result.publicToken));
      return;
    }

    let item: PlaidItem;
    try {
      const exchangeResult = await this.client!.exchange(result.publicToken, this.closing.signal);
      item = {
        itemId: exchangeResult.itemId,
        accessToken: exchangeResult.accessToken,
        institutionId: result.institutionId,
        institution: result.institution,
      };
    } catch (error) {
      this.endConnect(this.closing.signal.aborted ? slotError : bankErrorMessage(error));
      return;
    }

    try {
      await writeDataFile(this.configDir, this.itemsFile, [...this.items, item]);
      this.items = [...this.items, item];
    } catch (error) {
      const removed = await this.removeFromPlaid(item.accessToken);
      this.endConnect(removed ? bankErrorMessage(error) : STILL_HAS_ACCESS_MESSAGE);
      return;
    }

    let done = await this.syncOne(item);
    for (let i = 0; !done && i < HISTORY_REPEATS && !this.closing.signal.aborted; i++) {
      await this.wait(HISTORY_WAIT_MS, this.closing.signal);
      if (this.closing.signal.aborted) break;
      done = await this.syncOne(item);
    }

    this.endConnect(slotError);
  }
  // FACTORY:END finish-link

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
  let items: PlaidItem[] = [];
  let slots: PlaidSlot[] = [];
  let syncStates: SyncState[] = [];
  let setup: string | null = options.setup;

  // Read items
  try {
    await checkPrivateFile(options.configDir, options.itemsFile);
    items = await readDataFile(options.configDir, plaidItemsFile(options.itemsFile));
  } catch (error) {
    if (error instanceof PlaidSetupError || error instanceof DataFileError) {
      setup = error.message;
      items = [];
    } else {
      throw error;
    }
  }

  // Read slots (only when options.slotsFile is not null)
  if (options.slotsFile !== null) {
    try {
      await checkPrivateFile(options.configDir, options.slotsFile);
      slots = await readDataFile(options.configDir, plaidSlotsFile(options.slotsFile));
    } catch (error) {
      if (error instanceof PlaidSetupError || error instanceof DataFileError) {
        setup = error.message;
        slots = [];
      } else {
        throw error;
      }
    }
  }

  // Read sync state
  try {
    syncStates = await readDataFile(options.dir, SYNC_STATE_FILE);
  } catch (error) {
    if (error instanceof DataFileError) {
      setup = error.message;
      syncStates = [];
    } else {
      throw error;
    }
  }

  return new BankManager({ ...options, setup }, items, syncStates, slots);
}
// FACTORY:END create-banks
