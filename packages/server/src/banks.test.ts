// AC8 and AC10: connecting and syncing banks, with a hand-made client and clock.
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SYNC_STATE_FILE } from "./bank-sync.ts";
import { BankError, bankErrorMessage, createBanks, delay, type Banks } from "./banks.ts";
import { account, fakeClient, page, snapshot, transaction } from "./fake-plaid.ts";
import { PlaidError, type LinkResult } from "./plaid-client.ts";
import { plaidItemsFile, plaidSlotsFile, type PlaidItem } from "./plaid-files.ts";
import { enqueue } from "./queue.ts";
import { DataFileError, readDataFile, writeDataFile } from "./storage.ts";

const PLAID_ITEMS_FILE = plaidItemsFile("plaid-items.sandbox.json");
const SLOTS_FILE = plaidSlotsFile("plaid-slots.production.json");
const PRODUCTION_ITEMS = plaidItemsFile("plaid-items.production.json");
const BUSY = "The app is already working on your banks. Wait until it finishes.";
const NOT_CONNECTED = "The bank wasn't connected.";
const done: LinkResult = { status: "done", publicToken: "public-MARK", institutionId: "ins_1", institution: "Platypus" };
const item = (n: number): PlaidItem => ({ itemId: `item-${n}`, accessToken: `access-MARK-${n}`, institutionId: `ins_${n}`, institution: `Bank ${n}` });

let base: string;
let dir: string;
let configDir: string;
let client: ReturnType<typeof fakeClient>;
let clock: number;
let waits: number[];
/** While true, a wait lasts until release() or abort. */
let hold: boolean;
let held: (() => void)[];
const opened: Banks[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-banks-"));
  dir = join(base, "sandbox");
  configDir = join(base, "config");
  client = fakeClient();
  clock = Date.parse("2026-04-01T00:00:00.000Z");
  waits = [];
  hold = false;
  held = [];
});
afterEach(async () => {
  for (const banks of opened.splice(0)) await banks.close();
  await rm(base, { recursive: true, force: true });
});

const wait = (ms: number, signal: AbortSignal) => {
  waits.push(ms);
  clock += ms;
  if (!hold || signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    held.push(resolve);
    signal.addEventListener("abort", () => resolve());
  });
};
const release = () => held.splice(0).forEach((resolve) => resolve());

async function open(options: { setup?: string; production?: boolean } = {}): Promise<Banks> {
  const banks = await createBanks({
    client: options.setup === undefined ? client : null,
    setup: options.setup ?? null,
    dir,
    configDir,
    itemsFile: options.production ? PRODUCTION_ITEMS.name : PLAID_ITEMS_FILE.name,
    slotsFile: options.production ? SLOTS_FILE.name : null,
    now: () => new Date(clock),
    wait,
  });
  opened.push(banks);
  return banks;
}
const idle = (banks: Banks) => vi.waitFor(() => expect(banks.state().status).toBe("idle"));
const seed = (...items: PlaidItem[]) => writeDataFile(configDir, PLAID_ITEMS_FILE, items);
const error = (work: () => unknown) => Promise.resolve().then(work).then(() => null, (e: unknown) => e as BankError);

describe("bankErrorMessage", () => {
  it.each([
    [new PlaidError("UNREACHABLE"), "Couldn't reach Plaid. Try again."],
    [new PlaidError("INVALID_API_KEYS"), "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."],
    [new PlaidError("ITEM_LOGIN_REQUIRED"), "This bank needs a new sign-in."],
    [new PlaidError("RATE_LIMIT"), "Plaid couldn't complete the request. Try again later."],
    [new PlaidError(null), "Plaid couldn't complete the request. Try again later."],
    [new DataFileError("accounts.json is damaged: not valid JSON"), "accounts.json is damaged: not valid JSON"],
    [new Error("MARK"), "Couldn't save the bank's data."],
    ["MARK", "Couldn't save the bank's data."],
  ])("%s", (failure, message) => {
    expect(bankErrorMessage(failure)).toBe(message);
  });
});

describe("delay", () => {
  afterEach(() => vi.useRealTimers());

  it("resolves after the time", async () => {
    vi.useFakeTimers();
    let done = false;
    void delay(2000, new AbortController().signal).then(() => (done = true));
    await vi.advanceTimersByTimeAsync(1999);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  it("resolves at once on abort, leaving no timer", async () => {
    vi.useFakeTimers();
    const abort = new AbortController();
    const work = delay(60_000, abort.signal);
    abort.abort();
    await expect(work).resolves.toBeUndefined();
    await expect(delay(60_000, abort.signal)).resolves.toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("createBanks", () => {
  it("starts idle with the stored banks, without any request", async () => {
    await seed(item(1), item(2));
    await writeDataFile(dir, SYNC_STATE_FILE, [{ itemId: "item-2", cursor: "c", syncedAt: "2026-03-01T00:00:00.000Z", accountIds: [], skippedAccounts: 2 }]);
    const banks = await open();
    const state = banks.state();
    expect(state).toStrictEqual({
      status: "idle", setup: null, linkUrl: null, signInBankId: null, error: null, slots: null,
      banks: [
        { id: "item-1", name: "Bank 1", syncedAt: null, skippedAccounts: 0, error: null, needsSignIn: false },
        { id: "item-2", name: "Bank 2", syncedAt: "2026-03-01T00:00:00.000Z", skippedAccounts: 2, error: null, needsSignIn: false },
      ],
    });
    state.banks.length = 0;
    expect(banks.state().banks).toHaveLength(2);
    expect(JSON.stringify(banks.state())).not.toContain("MARK");
    for (const fn of Object.values(client)) expect(fn).not.toHaveBeenCalled();
  });

  it("refuses connect and sync with 409 while setup is set", async () => {
    const banks = await open({ setup: "Add the keys." });
    expect(banks.state().setup).toBe("Add the keys.");
    for (const work of [() => banks.connect(), () => banks.sync({ refresh: false })]) {
      const e = await error(work);
      expect(e).toBeInstanceOf(BankError);
      expect([e?.status, e?.message]).toEqual([409, "Add the keys."]);
    }
    expect(banks.cancel().status).toBe("idle");
  });

  it.each(["items", "sync state"])("reports a damaged %s file and never overwrites it", async (which) => {
    const path = which === "items" ? join(configDir, PLAID_ITEMS_FILE.name) : join(dir, "sync-state.json");
    await mkdir(join(path, ".."), { recursive: true });
    await writeFile(path, "damaged", { mode: 0o600 });
    const banks = await open();
    expect(banks.state().setup).toBe(`${which === "items" ? PLAID_ITEMS_FILE.name : "sync-state.json"} is damaged: not valid JSON`);
    expect((await error(() => banks.connect()))?.status).toBe(409);
    expect((await error(() => banks.sync({ refresh: false })))?.status).toBe(409);
    expect(await readFile(path, "utf8")).toBe("damaged");
  });
});

describe("connect", () => {
  it("is connecting at once, then resolves with the link", async () => {
    hold = true;
    const banks = await open();
    const work = banks.connect();
    expect(banks.state().status).toBe("connecting");
    expect((await error(() => banks.connect()))?.message).toBe(BUSY);
    expect((await error(() => banks.sync({ refresh: true })))?.status).toBe(409);
    await expect(work).resolves.toMatchObject({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x", error: null });
    expect(JSON.stringify(banks.state())).not.toContain("MARK");
    expect(waits).toEqual([2000]);
    expect(client.linkResult).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(waits).toEqual([2000, 2000]));
    expect(client.linkResult).toHaveBeenCalledWith("link-MARK", expect.anything());
  });

  it("returns to idle with a 502 when the link cannot be made", async () => {
    client.createLink.mockRejectedValueOnce(new PlaidError("INVALID_API_KEYS"));
    const banks = await open();
    const e = await error(() => banks.connect());
    expect([e?.status, e?.message]).toEqual([502, "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."]);
    expect(banks.state()).toMatchObject({ status: "idle", linkUrl: null });
  });

  it("exchanges, saves the token for the user only, and syncs", async () => {
    client.linkResult.mockResolvedValueOnce({ status: "waiting" }).mockResolvedValue(done);
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(client.exchange).toHaveBeenCalledWith("public-MARK", expect.anything());
    expect(await readDataFile(configDir, PLAID_ITEMS_FILE)).toEqual([
      { itemId: "item-1", accessToken: "access-MARK-1", institutionId: "ins_1", institution: "Platypus" },
    ]);
    expect((await stat(join(configDir, PLAID_ITEMS_FILE.name))).mode & 0o777).toBe(0o600);
    expect(banks.state()).toMatchObject({
      error: null, linkUrl: null,
      banks: [{ name: "Platypus", syncedAt: expect.any(String), error: null }],
    });
    expect(client.accounts).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([2000, 2000]);
    const files = await snapshot(dir);
    expect(Object.keys(files)).toContain("accounts.json");
    expect(JSON.stringify([files, banks.state()])).not.toContain("MARK");
  });

  it("repeats the sync every 5 seconds until history is complete", async () => {
    client.linkResult.mockResolvedValue(done);
    const early = page({ transactions_update_status: "INITIAL_UPDATE_COMPLETE" });
    client.transactionPage.mockResolvedValueOnce(early).mockRejectedValueOnce(new PlaidError("UNREACHABLE")).mockResolvedValueOnce(early);
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(client.transactionPage).toHaveBeenCalledTimes(4);
    expect(waits).toEqual([2000, 5000, 5000, 5000]);
    expect(banks.state().banks[0]?.error).toBeNull();
  });

  it("stops repeating after 12 times", async () => {
    client.linkResult.mockResolvedValue(done);
    client.transactionPage.mockResolvedValue(page({ transactions_update_status: "NOT_READY" }));
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(client.transactionPage).toHaveBeenCalledTimes(13);
    expect(waits.filter((ms) => ms === 5000)).toHaveLength(12);
  });

  it("is syncing, and cancel does nothing, after the user finished", async () => {
    client.linkResult.mockResolvedValue(done);
    let finish!: () => void;
    client.exchange.mockImplementation(() => new Promise((resolve) => (finish = () => resolve({ itemId: "item-1", accessToken: "a" }))));
    const banks = await open();
    await banks.connect();
    await vi.waitFor(() => expect(banks.state().status).toBe("syncing"));
    expect(banks.cancel()).toMatchObject({ status: "syncing", linkUrl: null });
    finish();
    await idle(banks);
    expect(banks.state().banks).toHaveLength(1);
  });

  it.each([
    ["ended", async () => ({ status: "ended" }) as LinkResult, NOT_CONNECTED],
    ["another error", async (): Promise<LinkResult> => { throw new PlaidError("INVALID_LINK_TOKEN"); }, "Plaid couldn't complete the request. Try again later."],
  ])("goes idle with an error when the check says %s", async (_name, result, message) => {
    client.linkResult.mockImplementation(result);
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(banks.state()).toMatchObject({ error: message, linkUrl: null, banks: [] });
    expect(client.linkResult).toHaveBeenCalledTimes(1);
    client.linkResult.mockResolvedValue(done);
    await expect(banks.connect()).resolves.toMatchObject({ error: null });
  });

  it("retries an unreachable check", async () => {
    client.linkResult.mockRejectedValueOnce(new PlaidError("UNREACHABLE")).mockResolvedValue(done);
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(banks.state().banks).toHaveLength(1);
  });

  it.each([["waiting"], ["unreachable"]])("gives up after 30 minutes of %s", async (kind) => {
    if (kind === "unreachable") client.linkResult.mockRejectedValue(new PlaidError("UNREACHABLE"));
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(client.linkResult).toHaveBeenCalledTimes(900);
    expect(banks.state().error).toBe(NOT_CONNECTED);
  });

  it("exchanges for a bank already connected only to remove it, saving nothing", async () => {
    await seed(item(1));
    const before = await readFile(join(configDir, PLAID_ITEMS_FILE.name), "utf8");
    client.linkResult.mockResolvedValue(done);
    client.exchange.mockResolvedValue({ itemId: "item-9", accessToken: "access-MARK-9" });
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(banks.state().error).toBe("That bank is already connected.");
    expect(client.exchange).toHaveBeenCalledWith("public-MARK", expect.anything());
    expect(client.removeItem.mock.calls.map((c) => c[0])).toEqual(["access-MARK-9"]);
    expect(banks.state().banks).toHaveLength(1);
    expect(await readFile(join(configDir, PLAID_ITEMS_FILE.name), "utf8")).toBe(before);
    expect(client.accounts).not.toHaveBeenCalled();
    expect(await snapshot(dir)).toEqual({});
  });

  it("connects a second bank without an institution id", async () => {
    await seed({ ...item(1), institutionId: null });
    client.linkResult.mockResolvedValue({ status: "done", publicToken: "p", institutionId: null, institution: "Bank" });
    client.exchange.mockResolvedValue({ itemId: "item-2", accessToken: "t2" });
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(await readDataFile(configDir, PLAID_ITEMS_FILE)).toHaveLength(2);
  });

  it("shows a failed exchange", async () => {
    client.linkResult.mockResolvedValue(done);
    client.exchange.mockRejectedValue(new PlaidError("UNREACHABLE"));
    const banks = await open();
    await banks.connect();
    await idle(banks);
    expect(banks.state()).toMatchObject({ error: "Couldn't reach Plaid. Try again.", banks: [] });
  });

  it("shows a token that could not be saved", async () => {
    client.linkResult.mockResolvedValue(done);
    const banks = await open();
    await writeFile(configDir, "in the way");
    await banks.connect();
    await idle(banks);
    expect(banks.state()).toMatchObject({ error: "Couldn't save the bank's data.", banks: [] });
    expect(client.accounts).not.toHaveBeenCalled();
  });
});

describe("cancel", () => {
  it("stops waiting for Plaid, and allows another connect", async () => {
    hold = true;
    const banks = await open();
    await banks.connect();
    expect(banks.cancel()).toMatchObject({ status: "idle", linkUrl: null, error: null });
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(client.linkResult).not.toHaveBeenCalled();
    await expect(banks.connect()).resolves.toMatchObject({ status: "connecting" });
  });

  it("ignores an answer that arrives after it", async () => {
    let answer!: (result: LinkResult) => void;
    client.linkResult.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const banks = await open();
    await banks.connect();
    await vi.waitFor(() => expect(client.linkResult).toHaveBeenCalled());
    banks.cancel();
    answer(done);
    await new Promise((r) => setTimeout(r, 20));
    expect(client.exchange).not.toHaveBeenCalled();
    expect(banks.state()).toMatchObject({ status: "idle", error: null });
  });

  it("while the link is being made gives an idle state", async () => {
    let answer!: (link: { linkToken: string; url: string }) => void;
    client.createLink.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const banks = await open();
    const work = banks.connect();
    banks.cancel();
    answer({ linkToken: "l", url: "https://plaid.com/x" });
    await expect(work).resolves.toMatchObject({ status: "idle", linkUrl: null });
    expect(waits).toEqual([]);
  });
});

describe("a cancelled connect", () => {
  it.each(["resolves", "fails"])("does not disturb the next one when its link request %s late", async (how) => {
    hold = true;
    const first: { resolve?: (link: { linkToken: string; url: string }) => void; reject?: (e: Error) => void } = {};
    client.createLink.mockImplementationOnce(() => new Promise((resolve, reject) => Object.assign(first, { resolve, reject })));
    const banks = await open();
    const old = banks.connect().catch(() => null);
    banks.cancel();
    await banks.connect();
    if (how === "resolves") first.resolve!({ linkToken: "old", url: "https://plaid.com/old" });
    else first.reject!(new PlaidError("UNREACHABLE"));
    await old;
    expect(banks.state()).toMatchObject({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" });
    expect(waits).toEqual([2000]);
  });
});

describe("sync", () => {
  it("stays idle with no banks", async () => {
    const banks = await open();
    expect(banks.sync({ refresh: true }).status).toBe("idle");
    expect(client.refresh).not.toHaveBeenCalled();
    expect(waits).toEqual([]);
  });

  it("returns at once as syncing and is busy until done", async () => {
    await seed(item(1));
    const banks = await open();
    expect(banks.sync({ refresh: false }).status).toBe("syncing");
    expect((await error(() => banks.sync({ refresh: false })))?.message).toBe(BUSY);
    expect((await error(() => banks.connect()))?.status).toBe(409);
    expect(banks.cancel().status).toBe("syncing");
    await idle(banks);
    expect(client.refresh).not.toHaveBeenCalled();
    expect(waits).toEqual([]);
    expect(banks.state().banks[0]?.syncedAt).toBe("2026-04-01T00:00:00.000Z");
  });

  it("refreshes every bank first, ignoring failures, and waits 3 seconds", async () => {
    await seed(item(1), item(2));
    client.refresh.mockRejectedValue(new PlaidError("PRODUCT_NOT_READY"));
    client.accounts.mockImplementation(async (token) => [account(`a-${token.slice(-1)}`)]);
    client.transactionPage.mockImplementation(async (token) => page({ added: [transaction(`t${token.slice(-1)}`, { account_id: `a-${token.slice(-1)}` })] }));
    const banks = await open();
    banks.sync({ refresh: true });
    await idle(banks);
    expect(client.refresh.mock.calls.map((c) => c[0])).toEqual(["access-MARK-1", "access-MARK-2"]);
    expect(waits).toEqual([3000]);
    expect(banks.state().banks.map((b) => b.error)).toEqual([null, null]);
  });

  it("syncs the other bank when one fails, and clears the error on success", async () => {
    await seed(item(1), item(2));
    client.accounts.mockImplementation(async (token) => {
      if (token === "access-MARK-1") throw new PlaidError("ITEM_LOGIN_REQUIRED");
      return [account("chk")];
    });
    const banks = await open();
    banks.sync({ refresh: false });
    await idle(banks);
    expect(banks.state()).toMatchObject({
      error: null,
      banks: [
        { error: null, needsSignIn: true, syncedAt: null },
        { error: null, syncedAt: expect.any(String) },
      ],
    });
    client.accounts.mockResolvedValue([account("chk")]);
    banks.sync({ refresh: false });
    await idle(banks);
    expect(banks.state().banks[0]?.error).toBeNull();
  });

  it("starts from the stored cursor", async () => {
    await seed(item(1));
    const banks = await open();
    banks.sync({ refresh: false });
    await idle(banks);
    banks.sync({ refresh: false });
    await idle(banks);
    expect(client.transactionPage.mock.calls.map((c) => c[1])).toEqual([null, "cursor-1"]);
  });

  it("shows a data file that is damaged", async () => {
    await seed(item(1));
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "accounts.json"), "damaged");
    const banks = await open();
    banks.sync({ refresh: false });
    await idle(banks);
    expect(banks.state().banks[0]?.error).toBe("accounts.json is damaged: not valid JSON");
    expect(await readFile(join(dir, "accounts.json"), "utf8")).toBe("damaged");
  });
});

describe("close", () => {
  it("resolves when idle, twice, and refuses work afterwards", async () => {
    await seed(item(1));
    const banks = await open();
    await banks.close();
    await expect(banks.close()).resolves.toBeUndefined();
    expect((await error(() => banks.sync({ refresh: false })))?.status).toBe(409);
    expect((await error(() => banks.connect()))?.status).toBe(409);
  });

  const hanging = (signal: AbortSignal) =>
    new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(new PlaidError("UNREACHABLE"))));

  it("aborts the link request while connecting", async () => {
    client.createLink.mockImplementation(hanging);
    const banks = await open();
    const work = banks.connect();
    await banks.close();
    await expect(work).resolves.toMatchObject({ linkUrl: null });
  });

  it("stops waiting for Plaid", async () => {
    hold = true;
    const banks = await open();
    await banks.connect();
    await banks.close();
    expect(client.linkResult).not.toHaveBeenCalled();
  });

  it("aborts a sync's requests and writes nothing", async () => {
    await seed(item(1), item(2));
    client.accounts.mockImplementation((_token, signal) => hanging(signal));
    const banks = await open();
    banks.sync({ refresh: false });
    await vi.waitFor(() => expect(client.accounts).toHaveBeenCalled());
    await banks.close();
    expect(client.accounts).toHaveBeenCalledTimes(1);
    expect(await snapshot(dir)).toEqual({});
    expect(banks.state().status).toBe("idle");
  });

  it("stops during the refresh wait", async () => {
    await seed(item(1));
    hold = true;
    const banks = await open();
    banks.sync({ refresh: true });
    await vi.waitFor(() => expect(waits).toEqual([3000]));
    await banks.close();
    expect(client.accounts).not.toHaveBeenCalled();
  });

  it("stops during the history wait", async () => {
    client.linkResult.mockResolvedValue(done);
    client.transactionPage.mockResolvedValue(page({ transactions_update_status: "NOT_READY" }));
    const banks = await open();
    client.transactionPage.mockImplementationOnce(async () => {
      hold = true;
      return page({ transactions_update_status: "NOT_READY" });
    });
    await banks.connect();
    await vi.waitFor(() => expect(waits).toContain(5000));
    await banks.close();
    expect(client.transactionPage).toHaveBeenCalledTimes(1);
  });

  it("lets a started write finish", async () => {
    await seed(item(1));
    const banks = await open();
    let unblock!: () => void;
    // The write waits its turn in the queue behind this task.
    void enqueue(() => new Promise<void>((resolve) => (unblock = resolve)));
    banks.sync({ refresh: false });
    await vi.waitFor(() => expect(client.liabilities).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    let closed = false;
    const closing = banks.close().then(() => (closed = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(closed).toBe(false);
    unblock();
    await closing;
    expect(Object.keys(await snapshot(dir))).toContain("sync-state.json");
  });
});

const WRONG = "The sign-in wasn't finished. Try again.";
const AGAIN = "https://secure.plaid.com/hl/again";

describe("detecting a bank that needs a new sign-in", () => {
  const sync = async (banks: Banks) => {
    banks.sync({ refresh: false });
    await idle(banks);
    return banks.state().banks;
  };

  it("asks first, and fetches nothing from a bank that needs it", async () => {
    await seed(item(1), item(2));
    client.needsSignIn.mockImplementation(async (token) => token === "access-MARK-1");
    const banks = await open();
    const [first, second] = await sync(banks);
    expect(client.needsSignIn.mock.calls.map((c) => c[0])).toEqual(["access-MARK-1", "access-MARK-2"]);
    expect(client.accounts.mock.calls.map((c) => c[0])).toEqual(["access-MARK-2"]);
    expect(first).toMatchObject({ needsSignIn: true, error: null, syncedAt: null });
    expect(second).toMatchObject({ needsSignIn: false, error: null, syncedAt: expect.any(String) });
    expect(banks.state().error).toBeNull();
  });

  it.each(["accounts", "transactionPage", "liabilities"] as const)("marks it from %s too", async (call) => {
    await seed(item(1));
    client[call].mockRejectedValue(new PlaidError("ITEM_LOGIN_REQUIRED"));
    const banks = await open();
    expect((await sync(banks))[0]).toMatchObject({ needsSignIn: true, error: null });
  });

  it("clears an earlier error when it marks the bank", async () => {
    await seed(item(1));
    client.needsSignIn.mockRejectedValueOnce(new PlaidError("UNREACHABLE"));
    const banks = await open();
    expect((await sync(banks))[0]).toMatchObject({ needsSignIn: false, error: "Couldn't reach Plaid. Try again." });
    client.needsSignIn.mockResolvedValue(true);
    expect((await sync(banks))[0]).toMatchObject({ needsSignIn: true, error: null });
  });

  it("keeps the mark through a failed sync and clears it after a good one", async () => {
    await seed(item(1));
    client.needsSignIn.mockResolvedValueOnce(true).mockRejectedValueOnce(new PlaidError("UNREACHABLE"));
    const banks = await open();
    await sync(banks);
    expect((await sync(banks))[0]).toMatchObject({ needsSignIn: true, error: "Couldn't reach Plaid. Try again." });
    expect((await sync(banks))[0]).toMatchObject({ needsSignIn: false, error: null, syncedAt: expect.any(String) });
  });

  it("is kept in memory only", async () => {
    await seed(item(1));
    client.needsSignIn.mockResolvedValue(true);
    const banks = await open();
    await sync(banks);
    expect((await open()).state().banks[0]?.needsSignIn).toBe(false);
  });
});

/** Banks with item-1 marked and item-2 healthy. */
async function marked(): Promise<Banks> {
  await seed(item(1), item(2));
  client.needsSignIn.mockImplementation(async (token) => token === "access-MARK-1");
  client.accounts.mockImplementation(async (token) => [account(`a-${token.slice(-1)}`)]);
  client.transactionPage.mockImplementation(async (token) => page({ added: [transaction(`t${token.slice(-1)}`, { account_id: `a-${token.slice(-1)}` })] }));
  const banks = await open();
  banks.sync({ refresh: false });
  await idle(banks);
  vi.clearAllMocks();
  waits = [];
  return banks;
}
const healthy = () => client.needsSignIn.mockResolvedValue(false);
const itemsFile = () => readFile(join(configDir, PLAID_ITEMS_FILE.name), "utf8");

describe("signIn", () => {
  it("is connecting at once, then resolves with the update mode link", async () => {
    const banks = await marked();
    hold = true;
    const work = banks.signIn("item-1");
    expect(banks.state()).toMatchObject({ status: "connecting", signInBankId: "item-1", linkUrl: null, error: null });
    await expect(work).resolves.toMatchObject({ status: "connecting", signInBankId: "item-1", linkUrl: AGAIN });
    expect(client.createSignInLink).toHaveBeenCalledWith("access-MARK-1", expect.anything());
    expect(client.createLink).not.toHaveBeenCalled();
    expect(JSON.stringify(banks.state())).not.toContain("MARK");
  });

  it.each(["done", "ended"])("syncs from the stored cursor when Plaid says %s, without exchanging", async (status) => {
    await seed(item(1));
    const banks = await open();
    banks.sync({ refresh: false });
    await idle(banks);
    client.needsSignIn.mockResolvedValueOnce(true);
    banks.sync({ refresh: false });
    await idle(banks);
    expect(banks.state().banks[0]?.needsSignIn).toBe(true);
    vi.clearAllMocks();
    const before = await itemsFile();
    client.linkResult.mockResolvedValue(status === "done" ? done : { status: "ended" });
    await banks.signIn("item-1");
    await idle(banks);
    expect(client.linkResult).toHaveBeenCalledWith("link-MARK-2", expect.anything());
    expect(client.transactionPage.mock.calls.map((c) => c[1])).toEqual(["cursor-1"]);
    expect(client.exchange).not.toHaveBeenCalled();
    expect(await itemsFile()).toBe(before);
    expect(banks.state()).toMatchObject({ error: null, linkUrl: null, signInBankId: null, banks: [{ id: "item-1", needsSignIn: false, error: null }] });
  });

  it("does not compare institutions or sync another bank", async () => {
    const banks = await marked();
    healthy();
    client.linkResult.mockResolvedValue(done);
    await banks.signIn("item-1");
    await idle(banks);
    expect(banks.state().error).toBeNull();
    expect(client.accounts.mock.calls.map((c) => c[0])).toEqual(["access-MARK-1"]);
  });

  it("is syncing without a link while it syncs, and cancel does nothing", async () => {
    const banks = await marked();
    healthy();
    client.linkResult.mockResolvedValue(done);
    let finish!: () => void;
    client.accounts.mockImplementation(() => new Promise((resolve) => (finish = () => resolve([account("a-1")]))));
    await banks.signIn("item-1");
    await vi.waitFor(() => expect(client.accounts).toHaveBeenCalled());
    expect(banks.state()).toMatchObject({ status: "syncing", linkUrl: null, signInBankId: null });
    expect(banks.cancel().status).toBe("syncing");
    expect((await error(() => banks.signIn("item-1")))?.message).toBe(BUSY);
    finish();
    await idle(banks);
    expect(banks.state().banks[0]?.needsSignIn).toBe(false);
  });

  it.each(["done", "ended"])("says it wasn't finished when still marked after %s", async (status) => {
    const banks = await marked();
    client.linkResult.mockResolvedValue(status === "done" ? done : { status: "ended" });
    await banks.signIn("item-1");
    await idle(banks);
    expect(banks.state()).toMatchObject({ error: WRONG, linkUrl: null, signInBankId: null, banks: [{ needsSignIn: true }, { needsSignIn: false }] });
    expect(client.accounts).not.toHaveBeenCalled();
    await expect(banks.signIn("item-1")).resolves.toMatchObject({ error: null, status: "connecting" });
  });

  it.each(["waiting", "unreachable"])("gives up after 30 minutes of %s", async (kind) => {
    const banks = await marked();
    if (kind === "unreachable") client.linkResult.mockRejectedValue(new PlaidError("UNREACHABLE"));
    await banks.signIn("item-1");
    await idle(banks);
    expect(client.linkResult).toHaveBeenCalledTimes(900);
    expect(new Set(waits)).toEqual(new Set([2000]));
    expect(banks.state()).toMatchObject({ error: WRONG, linkUrl: null, signInBankId: null });
    expect(client.needsSignIn).not.toHaveBeenCalled();
  });

  it("retries an unreachable check", async () => {
    const banks = await marked();
    healthy();
    client.linkResult.mockRejectedValueOnce(new PlaidError("UNREACHABLE")).mockResolvedValueOnce({ status: "waiting" }).mockResolvedValue(done);
    await banks.signIn("item-1");
    await idle(banks);
    expect(client.linkResult).toHaveBeenCalledTimes(3);
    expect(banks.state().banks[0]?.needsSignIn).toBe(false);
  });

  it("shows another failed check", async () => {
    const banks = await marked();
    client.linkResult.mockRejectedValue(new PlaidError("INVALID_API_KEYS"));
    await banks.signIn("item-1");
    await idle(banks);
    expect(banks.state()).toMatchObject({
      error: "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app.",
      linkUrl: null, signInBankId: null,
    });
    expect(client.linkResult).toHaveBeenCalledTimes(1);
  });

  it("returns to idle with a 502 when the link cannot be made", async () => {
    const banks = await marked();
    client.createSignInLink.mockRejectedValueOnce(new PlaidError("UNREACHABLE"));
    const e = await error(() => banks.signIn("item-1"));
    expect(e).toBeInstanceOf(BankError);
    expect([e?.status, e?.message]).toEqual([502, "Couldn't reach Plaid. Try again."]);
    expect(banks.state()).toMatchObject({ status: "idle", linkUrl: null, signInBankId: null, banks: [{ needsSignIn: true }, {}] });
  });

  it("can be cancelled, keeps the mark, and the next sync clears it if the user had finished", async () => {
    const banks = await marked();
    hold = true;
    await banks.signIn("item-1");
    expect(banks.cancel()).toMatchObject({ status: "idle", linkUrl: null, signInBankId: null, error: null, banks: [{ needsSignIn: true }, {}] });
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(client.linkResult).not.toHaveBeenCalled();
    healthy();
    banks.sync({ refresh: false });
    await idle(banks);
    expect(banks.state().banks[0]?.needsSignIn).toBe(false);
  });

  it("ignores an answer that arrives after cancel", async () => {
    const banks = await marked();
    let answer!: (result: LinkResult) => void;
    client.linkResult.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await banks.signIn("item-1");
    await vi.waitFor(() => expect(client.linkResult).toHaveBeenCalled());
    banks.cancel();
    answer(done);
    await new Promise((r) => setTimeout(r, 20));
    expect(client.needsSignIn).not.toHaveBeenCalled();
    expect(banks.state()).toMatchObject({ status: "idle", error: null });
  });

  it.each(["resolves", "fails"])("cancelled while the link is made, which then %s", async (how) => {
    const banks = await marked();
    let answer!: () => void;
    client.createSignInLink.mockImplementation(() => new Promise((resolve, reject) => {
      answer = () => (how === "resolves" ? resolve({ linkToken: "l", url: AGAIN }) : reject(new PlaidError("UNREACHABLE")));
    }));
    const work = banks.signIn("item-1");
    banks.cancel();
    answer();
    await expect(work).resolves.toMatchObject({ status: "idle", linkUrl: null, signInBankId: null });
    expect(waits).toEqual([]);
  });

  it("is stopped by close while waiting and while the link is made", async () => {
    const banks = await marked();
    hold = true;
    await banks.signIn("item-1");
    await banks.close();
    expect(client.linkResult).not.toHaveBeenCalled();

    const other = await marked();
    client.createSignInLink.mockImplementation((_token, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(new PlaidError("UNREACHABLE")))));
    const work = other.signIn("item-1");
    await other.close();
    await expect(work).resolves.toMatchObject({ linkUrl: null, signInBankId: null });
  });

  it("returns the same link while waiting, and makes no new one", async () => {
    const banks = await marked();
    hold = true;
    const first = await banks.signIn("item-1");
    await expect(banks.signIn("item-1")).resolves.toEqual(first);
    expect(client.createSignInLink).toHaveBeenCalledTimes(1);
  });

  const refused = async (banks: Banks, id: string, status: number, message: string) => {
    const e = await error(() => banks.signIn(id));
    expect(e).toBeInstanceOf(BankError);
    expect([e?.status, e?.message]).toEqual([status, message]);
  };

  it("refuses with setup set, before anything else", async () => {
    const banks = await open({ setup: "Add the keys." });
    await refused(banks, "nope", 409, "Add the keys.");
  });

  it("refuses when closed", async () => {
    const banks = await marked();
    await banks.close();
    await refused(banks, "item-1", 409, BUSY);
  });

  it("refuses while busy: another bank, a new connection, a link being made", async () => {
    const banks = await marked();
    hold = true;
    let answer!: (link: { linkToken: string; url: string }) => void;
    client.createSignInLink.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const work = banks.signIn("item-1");
    await refused(banks, "item-1", 409, BUSY);
    answer({ linkToken: "l", url: AGAIN });
    await work;
    await refused(banks, "item-2", 409, BUSY);
    await refused(banks, "nope", 409, BUSY);
    banks.cancel();
    await banks.connect();
    await refused(banks, "item-1", 409, BUSY);
    banks.cancel();
  });

  it("refuses an unknown bank and one that needs nothing", async () => {
    const banks = await marked();
    await refused(banks, "nope", 404, "That bank isn't connected.");
    await refused(banks, "item-2", 409, "That bank doesn't need a new sign-in.");
    expect(banks.state().status).toBe("idle");
    expect(client.createSignInLink).not.toHaveBeenCalled();
  });
});

const SLOT_LOST = "The bank was connected, but its connection slot couldn't be recorded.";
const STILL = "Plaid may still have access to this bank. Remove it at my.plaid.com.";
const AT = "2026-04-01T00:00:02.000Z";
const slotsText = () => readFile(join(configDir, SLOTS_FILE.name), "utf8");
const storedSlots = () => readDataFile(configDir, SLOTS_FILE);
const used = (banks: Banks) => banks.state().slots?.used;

async function connectProduction(banks: Banks) {
  await banks.connect();
  await idle(banks);
}
/** Puts a directory where a config file would be written. */
const block = (name: string) => mkdir(join(configDir, name), { recursive: true, mode: 0o700 });

describe("connection slots", () => {
  beforeEach(() => {
    client.linkResult.mockResolvedValue(done);
  });

  it("are not counted in the sandbox", async () => {
    const banks = await open();
    expect(banks.state().slots).toBeNull();
    await connectProduction(banks);
    expect(banks.state().slots).toBeNull();
    expect(Object.keys(await snapshot(configDir))).toEqual([PLAID_ITEMS_FILE.name]);
  });

  it("records one before the exchange, for the user only", async () => {
    const banks = await open({ production: true });
    expect(banks.state().slots).toStrictEqual({ used: 0, limit: 10 });
    let atExchange: unknown;
    client.exchange.mockImplementation(async () => {
      atExchange = await storedSlots();
      return { itemId: "item-1", accessToken: "access-MARK-1" };
    });
    await connectProduction(banks);
    expect(atExchange).toEqual([{ usedAt: AT, institution: "Platypus" }]);
    expect(await storedSlots()).toEqual(atExchange);
    expect((await stat(join(configDir, SLOTS_FILE.name))).mode & 0o777).toBe(0o600);
    expect(await slotsText()).not.toContain("MARK");
    expect(banks.state()).toMatchObject({ error: null, slots: { used: 1, limit: 10 } });
    expect(client.removeItem).not.toHaveBeenCalled();
  });

  it("appends to the earlier ones", async () => {
    const old = { usedAt: "2025-01-01T00:00:00.000Z", institution: "Old" };
    await writeDataFile(configDir, SLOTS_FILE, [old]);
    const banks = await open({ production: true });
    await connectProduction(banks);
    expect(await storedSlots()).toEqual([old, { usedAt: AT, institution: "Platypus" }]);
    expect(used(banks)).toBe(2);
  });

  it("counts at least the connected banks", async () => {
    await writeDataFile(configDir, PRODUCTION_ITEMS, [item(1), item(2)]);
    expect(used(await open({ production: true }))).toBe(2);
  });

  it("survives a restart and deletion of the items file", async () => {
    const banks = await open({ production: true });
    await connectProduction(banks);
    await banks.close();
    expect(used(await open({ production: true }))).toBe(1);
    await rm(join(configDir, PRODUCTION_ITEMS.name));
    const again = await open({ production: true });
    expect(again.state().banks).toEqual([]);
    expect(used(again)).toBe(1);
  });

  it("records one for a duplicate bank", async () => {
    await writeDataFile(configDir, PRODUCTION_ITEMS, [item(1)]);
    const banks = await open({ production: true });
    await connectProduction(banks);
    expect(await storedSlots()).toHaveLength(1);
    expect(banks.state().error).toBe("That bank is already connected.");
    expect(client.removeItem.mock.calls.map((c) => c[0])).toEqual(["access-MARK-1"]);
  });

  it("records one when the exchange fails, without removing anything", async () => {
    client.exchange.mockRejectedValue(new PlaidError("UNREACHABLE"));
    const banks = await open({ production: true });
    await connectProduction(banks);
    expect(await storedSlots()).toHaveLength(1);
    expect(banks.state()).toMatchObject({ error: "Couldn't reach Plaid. Try again.", banks: [], slots: { used: 1 } });
    expect(client.removeItem).not.toHaveBeenCalled();
  });

  it("records one when the save fails, and removes the Item", async () => {
    const banks = await open({ production: true });
    await block(PRODUCTION_ITEMS.name);
    await connectProduction(banks);
    expect(await storedSlots()).toHaveLength(1);
    expect(banks.state()).toMatchObject({ error: "Couldn't save the bank's data.", banks: [], slots: { used: 1 } });
    expect(client.removeItem.mock.calls.map((c) => c[0])).toEqual(["access-MARK-1"]);
    expect(client.accounts).not.toHaveBeenCalled();
  });

  it.each([["ended"], ["waiting"]] as const)("records none when the link is %s until the end", async (status) => {
    client.linkResult.mockResolvedValue({ status });
    const banks = await open({ production: true });
    await connectProduction(banks);
    expect(used(banks)).toBe(0);
    expect(await snapshot(configDir)).toEqual({});
  });

  it("records none for a cancel", async () => {
    hold = true;
    const banks = await open({ production: true });
    await banks.connect();
    banks.cancel();
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(used(banks)).toBe(0);
    expect(await snapshot(configDir)).toEqual({});
  });

  it("records none for a renewal", async () => {
    await writeDataFile(configDir, PRODUCTION_ITEMS, [item(1)]);
    client.needsSignIn.mockResolvedValueOnce(true);
    const banks = await open({ production: true });
    banks.sync({ refresh: false });
    await idle(banks);
    await banks.signIn("item-1");
    await idle(banks);
    expect(client.linkResult).toHaveBeenCalled();
    expect(Object.keys(await snapshot(configDir))).toEqual([PRODUCTION_ITEMS.name]);
    expect(client.exchange).not.toHaveBeenCalled();
    expect(client.removeItem).not.toHaveBeenCalled();
  });

  it("connects anyway when the slot can't be written, and says so", async () => {
    const banks = await open({ production: true });
    await block(SLOTS_FILE.name);
    await connectProduction(banks);
    expect(banks.state()).toMatchObject({ status: "idle", error: SLOT_LOST, banks: [{ name: "Platypus" }], slots: { used: 1 } });
    expect(await readDataFile(configDir, PRODUCTION_ITEMS)).toHaveLength(1);
    expect(client.accounts).toHaveBeenCalled();
  });

  // The config directory can be read but not written, so the read succeeds and the write fails.
  it.skipIf(process.getuid?.() === 0)("counts a slot once when only its write fails, and stores it once later", async () => {
    await mkdir(configDir, { recursive: true });
    const banks = await open({ production: true });
    client.exchange.mockRejectedValue(new PlaidError(null));
    await chmod(configDir, 0o500);
    try {
      await connectProduction(banks);
    } finally {
      await chmod(configDir, 0o700);
    }
    expect(used(banks)).toBe(1);
    expect(await snapshot(configDir)).toEqual({});
    await connectProduction(banks);
    expect(used(banks)).toBe(2);
    expect(await storedSlots()).toHaveLength(2);
  });

  it.skipIf(process.getuid?.() === 0)("still connects and counts one slot when the write fails after a good read", async () => {
    await mkdir(configDir, { recursive: true });
    const banks = await open({ production: true });
    client.exchange.mockImplementation(async () => {
      await chmod(configDir, 0o700);
      return { itemId: "item-1", accessToken: "access-MARK-1" };
    });
    await chmod(configDir, 0o500);
    try {
      await connectProduction(banks);
    } finally {
      await chmod(configDir, 0o700);
    }
    expect(banks.state()).toMatchObject({ error: SLOT_LOST, banks: [{ name: "Platypus" }], slots: { used: 1 } });
  });

  it("never overwrites a slots file damaged while running, and keeps counting", async () => {
    const banks = await open({ production: true });
    await mkdir(configDir, { recursive: true });
    await writeFile(join(configDir, SLOTS_FILE.name), "damaged", { mode: 0o600 });
    client.exchange.mockRejectedValue(new PlaidError(null));
    await connectProduction(banks);
    expect(await slotsText()).toBe("damaged");
    expect(used(banks)).toBe(1);
    await connectProduction(banks);
    expect(used(banks)).toBe(2);
  });

  it("writes the unrecorded slot with the next one", async () => {
    client.exchange.mockRejectedValue(new PlaidError(null));
    const banks = await open({ production: true });
    await block(SLOTS_FILE.name);
    await connectProduction(banks);
    await rm(join(configDir, SLOTS_FILE.name), { recursive: true });
    await connectProduction(banks);
    expect(await storedSlots()).toHaveLength(2);
    expect(used(banks)).toBe(2);
  });

  it("lets a later error replace the slot error", async () => {
    await writeDataFile(configDir, PRODUCTION_ITEMS, [item(1)]);
    const banks = await open({ production: true });
    await block(SLOTS_FILE.name);
    await connectProduction(banks);
    expect(banks.state().error).toBe("That bank is already connected.");
  });
});

describe("removing an Item that isn't kept", () => {
  beforeEach(() => {
    client.linkResult.mockResolvedValue(done);
  });

  it.each(["exchange", "removal"])("points to my.plaid.com when a duplicate's %s fails", async (which) => {
    await seed(item(1));
    if (which === "exchange") client.exchange.mockRejectedValue(new PlaidError("UNREACHABLE"));
    else client.removeItem.mockRejectedValue(new Error("MARK"));
    const banks = await open();
    await connectProduction(banks);
    expect(banks.state()).toMatchObject({ status: "idle", error: STILL, banks: [{ id: "item-1" }] });
    expect(client.removeItem).toHaveBeenCalledTimes(which === "exchange" ? 0 : 1);
  });

  it("points to my.plaid.com when a failed save can't be undone", async () => {
    client.removeItem.mockRejectedValue(new PlaidError("UNREACHABLE"));
    const banks = await open();
    await block(PLAID_ITEMS_FILE.name);
    await connectProduction(banks);
    expect(banks.state()).toMatchObject({ error: STILL, banks: [] });
  });

  it.each(["duplicate", "failed save"])("is not stopped by close() after a %s", async (how) => {
    if (how === "duplicate") await seed(item(1));
    let finish!: () => void;
    let signal: AbortSignal | undefined;
    client.removeItem.mockImplementation((_token, s) => {
      signal = s;
      return new Promise<void>((resolve) => (finish = resolve));
    });
    const banks = await open();
    if (how === "failed save") await block(PLAID_ITEMS_FILE.name);
    await banks.connect();
    await vi.waitFor(() => expect(client.removeItem).toHaveBeenCalled());
    expect(banks.cancel()).toMatchObject({ status: "syncing", linkUrl: null });
    let closed = false;
    const closing = banks.close().then(() => (closed = true));
    await new Promise((r) => setTimeout(r, 20));
    expect(signal?.aborted).toBe(false);
    expect(closed).toBe(false);
    finish();
    await closing;
  });

  it("is not asked for on an ordinary connect or sync", async () => {
    const banks = await open({ production: true });
    await connectProduction(banks);
    banks.sync({ refresh: true });
    await idle(banks);
    expect(client.removeItem).not.toHaveBeenCalled();
  });
});

describe("unusable secret files", () => {
  const sets = [
    ["sandbox items", false, PLAID_ITEMS_FILE.name],
    ["production items", true, PRODUCTION_ITEMS.name],
    ["production slots", true, SLOTS_FILE.name],
  ] as const;

  async function refused(banks: Banks, path: string, content: string, mode: number) {
    for (const work of [() => banks.connect(), () => banks.sync({ refresh: true }), () => banks.signIn("item-1")]) {
      expect((await error(work))?.status).toBe(409);
    }
    for (const fn of Object.values(client)) expect(fn).not.toHaveBeenCalled();
    expect(await readFile(path, "utf8")).toBe(content);
    expect((await stat(path)).mode & 0o777).toBe(mode);
  }

  it.each(sets)("are refused when others can read the %s file", async (_n, production, name) => {
    await mkdir(configDir, { recursive: true });
    const path = join(configDir, name);
    await writeFile(path, "[]");
    await chmod(path, 0o644);
    const banks = await open({ production });
    expect(banks.state().setup).toBe(`Other users can read ~/.config/personalfinapp/${name}. Run chmod 600 on it, then restart the app.`);
    await refused(banks, path, "[]", 0o644);
  });

  it.each(sets)("are refused when the %s file is damaged", async (_n, production, name) => {
    await mkdir(configDir, { recursive: true });
    const path = join(configDir, name);
    await writeFile(path, "damaged", { mode: 0o600 });
    const banks = await open({ production });
    expect(banks.state().setup).toBe(`${name} is damaged: not valid JSON`);
    await refused(banks, path, "damaged", 0o600);
  });

  it("ignores the other set's files", async () => {
    await mkdir(configDir, { recursive: true });
    await writeFile(join(configDir, SLOTS_FILE.name), "damaged", { mode: 0o600 });
    await writeFile(join(configDir, PRODUCTION_ITEMS.name), "damaged", { mode: 0o600 });
    expect((await open()).state().setup).toBeNull();
  });
});
