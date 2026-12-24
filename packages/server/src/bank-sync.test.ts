// AC5, AC6 and AC7: syncing one bank into a data set.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyBankUpdate,
  changedMonths,
  fetchBank,
  fetchLiabilities,
  fetchTransactions,
  nextLabels,
  replaceOwned,
  SYNC_STATE_FILE,
} from "./bank-sync.ts";
import { account, fakeClient, page, snapshot, transaction } from "./fake-plaid.ts";
import { PlaidError } from "./plaid-client.ts";
import type { PlaidItem } from "./plaid-files.ts";
import {
  ACCOUNTS_FILE,
  LABELS_FILE,
  LIABILITIES_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  writeDataFile,
  writeTransactions,
} from "./storage.ts";

vi.mock("./storage.ts", async (original) => {
  const actual = await original<typeof import("./storage.ts")>();
  return { ...actual, writeDataFile: vi.fn(actual.writeDataFile), writeTransactions: vi.fn(actual.writeTransactions) };
});
const actual = await vi.importActual<typeof import("./storage.ts")>("./storage.ts");

const signal = new AbortController().signal;
const item: PlaidItem = { itemId: "item-1", accessToken: "access-MARK", institutionId: "ins_1", institution: "Platypus" };
const NOW = new Date("2026-04-01T10:00:00.000Z");
let dir: string;
let client: ReturnType<typeof fakeClient>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-sync-"));
  client = fakeClient();
  vi.mocked(writeDataFile).mockReset().mockImplementation(actual.writeDataFile);
  vi.mocked(writeTransactions).mockReset().mockImplementation(actual.writeTransactions);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function sync(c = client, i = item, now = NOW) {
  const states = await readDataFile(dir, SYNC_STATE_FILE);
  const cursor = states.find((s) => s.itemId === i.itemId)?.cursor ?? null;
  const update = await fetchBank(c, i, cursor, signal);
  await applyBankUpdate(dir, i.itemId, update, now);
}
const stored = async () => {
  const out = [];
  for (const month of await listTransactionMonths(dir)) out.push(...(await readTransactions(dir, month)));
  return out;
};
const ids = async () => (await stored()).map((t) => t.id).sort();
const labels = () => readDataFile(dir, LABELS_FILE);

describe("fetchTransactions", () => {
  it("combines several pages, each id ending once", async () => {
    client.transactionPage
      .mockResolvedValueOnce(page({ added: [transaction("a"), transaction("b"), transaction("d")], removed: [{ transaction_id: "c" }], next_cursor: "p1", has_more: true, transactions_update_status: "NOT_READY" }))
      .mockResolvedValueOnce(page({ added: [transaction("c")], modified: [transaction("a", { amount: 1 })], removed: [{ transaction_id: "b" }], next_cursor: "p2" }));
    const result = await fetchTransactions(client, "tok", "p0", signal);
    expect(result.upserts.map((t) => [t.transaction_id, t.amount]).sort()).toEqual([["a", 1], ["c", 12.34], ["d", 12.34]]);
    expect(result.removed).toEqual(["b"]);
    expect(result.cursor).toBe("p2");
    expect(result.historyComplete).toBe(true);
    expect(client.transactionPage.mock.calls.map((c) => c.slice(0, 2))).toEqual([["tok", "p0"], ["tok", "p1"]]);
  });

  it("stores an empty cursor as null, and knows history is incomplete", async () => {
    client.transactionPage.mockResolvedValueOnce(page({ next_cursor: "", transactions_update_status: "INITIAL_UPDATE_COMPLETE" }));
    await expect(fetchTransactions(client, "tok", null, signal)).resolves.toEqual({ upserts: [], removed: [], cursor: null, historyComplete: false });
  });

  const mutation = () => new PlaidError("TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION");

  it("starts again from the first cursor after a mutation", async () => {
    client.transactionPage
      .mockResolvedValueOnce(page({ added: [transaction("gone")], next_cursor: "p1", has_more: true }))
      .mockRejectedValueOnce(mutation())
      .mockResolvedValueOnce(page({ added: [transaction("kept")], next_cursor: "p9" }));
    const result = await fetchTransactions(client, "tok", "p0", signal);
    expect(result.upserts.map((t) => t.transaction_id)).toEqual(["kept"]);
    expect(client.transactionPage.mock.calls.map((c) => c[1])).toEqual(["p0", "p1", "p0"]);
  });

  it("gives up after 3 attempts", async () => {
    client.transactionPage.mockRejectedValue(mutation());
    await expect(fetchTransactions(client, "tok", null, signal)).rejects.toMatchObject({ code: "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" });
    expect(client.transactionPage).toHaveBeenCalledTimes(3);
  });

  it("does not retry another error", async () => {
    client.transactionPage.mockRejectedValue(new PlaidError("ITEM_LOGIN_REQUIRED"));
    await expect(fetchTransactions(client, "tok", null, signal)).rejects.toMatchObject({ code: "ITEM_LOGIN_REQUIRED" });
    expect(client.transactionPage).toHaveBeenCalledTimes(1);
  });
});

describe("fetchLiabilities and fetchBank", () => {
  it.each(["NO_LIABILITY_ACCOUNTS", "PRODUCTS_NOT_SUPPORTED", "ADDITIONAL_CONSENT_REQUIRED"])("%s means none", async (code) => {
    client.liabilities.mockRejectedValue(new PlaidError(code));
    await expect(fetchLiabilities(client, "tok", signal)).resolves.toEqual([]);
  });

  it("passes other liability errors on, and then nothing is written", async () => {
    client.liabilities.mockRejectedValue(new PlaidError("PRODUCT_NOT_READY"));
    await expect(sync()).rejects.toMatchObject({ code: "PRODUCT_NOT_READY" });
    expect(await snapshot(dir)).toEqual({});
  });

  it("maps accounts, transactions and moves, counting skipped accounts", async () => {
    client.accounts.mockResolvedValue([account("chk"), account("inv", { type: "investment" })]);
    client.transactionPage.mockResolvedValue(page({
      added: [
        transaction("pay", { personal_finance_category: { detailed: "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT" } }),
        transaction("eur", { iso_currency_code: "EUR", personal_finance_category: { detailed: "TRANSFER_OUT_SAVINGS" } }),
        transaction("food", { personal_finance_category: { detailed: "FOOD_AND_DRINK_COFFEE" } }),
      ],
      removed: [{ transaction_id: "old" }],
    }));
    const update = await fetchBank(client, item, null, signal);
    expect(update.accounts.map((a) => [a.id, a.institution])).toEqual([["chk", "Platypus"]]);
    expect(update.skippedAccounts).toBe(1);
    expect(update.upserts.map((t) => t.id)).toEqual(["pay", "food"]);
    expect(update.removed).toEqual(["old"]);
    expect(update.moves).toEqual({ pay: "card_payment" });
    expect(update).toMatchObject({ liabilities: [], cursor: "cursor-1", historyComplete: true });
    expect(client.accounts).toHaveBeenCalledWith("access-MARK", signal);
  });
});

const app = (id: string, date = "2026-03-10", extra: object = {}) => ({
  id, accountId: "chk", date, amountCents: -1, description: id, merchant: null, pending: false, pendingTransactionId: null, ...extra,
});

describe("nextLabels", () => {
  const posted = app("new", "2026-03-10", { pendingTransactionId: "old" });
  const user = { category: "shopping", setBy: "user" } as const;
  const agent = { category: "dining", setBy: "agent" } as const;

  it("carries a label over, never deleting and never changing its input", () => {
    const before = { old: user };
    expect(nextLabels(before, [posted], {})).toEqual({ old: user, new: user });
    expect(before).toEqual({ old: user });
    expect(nextLabels({ old: agent }, [posted], { new: "transfer" })).toEqual({ old: agent, new: agent });
  });

  it("replaces only an agent label with the user's", () => {
    expect(nextLabels({ old: user, new: agent }, [posted], {}).new).toEqual(user);
    expect(nextLabels({ old: agent, new: user }, [posted], {}).new).toEqual(user);
    expect(nextLabels({ old: { category: "gifts", setBy: "user" }, new: user }, [posted], { new: "transfer" }).new).toEqual(user);
    expect(nextLabels({ old: agent, new: { category: "travel", setBy: "agent" } }, [posted], {}).new).toEqual({ category: "travel", setBy: "agent" });
  });

  it("labels a move as the agent only when there is no label", () => {
    expect(nextLabels({}, [app("a")], { a: "transfer" })).toEqual({ a: { category: "transfer", setBy: "agent" } });
    expect(nextLabels({ a: user }, [app("a")], { a: "transfer" })).toEqual({ a: user });
    expect(nextLabels({}, [app("constructor")], {})).toEqual({});
  });
});

describe("changedMonths", () => {
  const months = () => new Map([["2026-02", [app("feb", "2026-02-01")]], ["2026-03", [app("a"), app("b")]]]);

  it("returns only months that change", () => {
    expect(changedMonths(months(), [app("a"), app("b")], ["zzz"])).toEqual(new Map());
    expect([...changedMonths(months(), [app("c")], []).keys()]).toEqual(["2026-03"]);
  });

  it("moves a changed date and leaves an emptied month empty", () => {
    const input = months();
    const result = changedMonths(input, [app("feb", "2026-04-02")], []);
    expect(result.get("2026-02")).toEqual([]);
    expect(result.get("2026-04")).toEqual([app("feb", "2026-04-02")]);
    expect(result.has("2026-03")).toBe(false);
    expect(input).toEqual(months());
  });

  it("removes by id and replaces by id", () => {
    const result = changedMonths(months(), [app("a", "2026-03-10", { amountCents: -5 })], ["b"]);
    expect(result.get("2026-03")).toEqual([app("a", "2026-03-10", { amountCents: -5 })]);
  });
});

describe("replaceOwned", () => {
  const key = (s: string) => s.split(":")[0]!;
  it("replaces in place, and again gives the same", () => {
    const next = ["b:2", "d:1"];
    const owned = new Set(["b", "c", "d"]);
    const once = replaceOwned(["a:1", "b:1", "x:1", "c:1"], next, owned, key);
    expect(once).toEqual(["a:1", "b:2", "d:1", "x:1"]);
    expect(replaceOwned(once, next, owned, key)).toEqual(once);
    expect(replaceOwned(["a:1"], next, owned, key)).toEqual(["a:1", "b:2", "d:1"]);
  });
});

describe("applyBankUpdate", () => {
  it("writes all of a first sync", async () => {
    client.accounts.mockResolvedValue([account("chk"), account("card", { type: "credit" }), account("inv", { type: "investment" })]);
    client.liabilities.mockResolvedValue({ credit: [{ account_id: "card", minimum_payment_amount: 25 }, { account_id: "inv" }] });
    client.transactionPage.mockResolvedValue(page({ added: [transaction("t1"), transaction("x", { account_id: "inv" })] }));
    await sync();
    expect((await readDataFile(dir, ACCOUNTS_FILE)).map((a) => a.id)).toEqual(["chk", "card"]);
    expect((await readDataFile(dir, LIABILITIES_FILE)).map((l) => l.accountId)).toEqual(["card"]);
    expect(await ids()).toEqual(["t1"]);
    expect(await readDataFile(dir, SYNC_STATE_FILE)).toEqual([
      { itemId: "item-1", cursor: "cursor-1", syncedAt: NOW.toISOString(), accountIds: ["chk", "card"], skippedAccounts: 1 },
    ]);
    expect(JSON.stringify(await snapshot(dir))).not.toContain("MARK");
  });

  it("adds, changes, removes and moves across months on a later sync", async () => {
    client.transactionPage.mockResolvedValueOnce(page({ added: [transaction("a"), transaction("b"), transaction("c")] }));
    await sync();
    client.transactionPage.mockResolvedValueOnce(page({
      added: [transaction("d", { date: "2026-04-01" })],
      modified: [transaction("a", { date: "2026-02-28" }), transaction("b", { amount: 99 })],
      removed: [{ transaction_id: "c" }],
      next_cursor: "cursor-2",
    }));
    await sync();
    expect(client.transactionPage.mock.lastCall?.[1]).toBe("cursor-1");
    expect((await readTransactions(dir, "2026-02")).map((t) => t.id)).toEqual(["a"]);
    expect((await readTransactions(dir, "2026-03")).map((t) => [t.id, t.amountCents])).toEqual([["b", -9900]]);
    expect((await readTransactions(dir, "2026-04")).map((t) => t.id)).toEqual(["d"]);
  });

  it("keeps two banks apart, and keeps a closed account's transactions", async () => {
    const other = fakeClient();
    const second = { ...item, itemId: "item-2", institution: "Other" };
    other.accounts.mockResolvedValue([account("o1", { type: "loan" })]);
    other.liabilities.mockResolvedValue({ student: [{ account_id: "o1" }] });
    other.transactionPage.mockResolvedValue(page({ added: [transaction("o-t", { account_id: "o1" })] }));
    client.accounts.mockResolvedValue([account("chk"), account("old")]);
    client.transactionPage.mockResolvedValueOnce(page({ added: [transaction("t1"), transaction("t2", { account_id: "old" })] }));
    await sync();
    await sync(other, second);
    client.accounts.mockResolvedValue([account("chk", {}, 5)]);
    client.transactionPage.mockResolvedValue(page({ added: [transaction("t3", { account_id: "old" }), transaction("intruder", { account_id: "o1" })] }));
    await sync();
    expect((await readDataFile(dir, ACCOUNTS_FILE)).map((a) => [a.id, a.balanceCents])).toEqual([["chk", 500], ["o1", -10000]]);
    expect((await readDataFile(dir, LIABILITIES_FILE)).map((l) => l.accountId)).toEqual(["o1"]);
    expect(await ids()).toEqual(["o-t", "t1", "t2", "t3"]);
    const states = await readDataFile(dir, SYNC_STATE_FILE);
    expect(states.map((s) => [s.itemId, s.accountIds])).toEqual([["item-1", ["chk", "old"]], ["item-2", ["o1"]]]);
  });

  it("puts a pending label on the posted transaction and keeps a user's", async () => {
    client.transactionPage.mockResolvedValueOnce(page({ added: [transaction("p1", { pending: true }), transaction("u")] }));
    await sync();
    await writeDataFile(dir, LABELS_FILE, { p1: { category: "gifts", setBy: "user" }, u: { category: "travel", setBy: "user" } });
    client.transactionPage.mockResolvedValueOnce(page({
      added: [transaction("q1", { pending_transaction_id: "p1", personal_finance_category: { detailed: "TRANSFER_OUT_SAVINGS" } })],
      modified: [transaction("u", { personal_finance_category: { detailed: "TRANSFER_OUT_SAVINGS" } })],
      removed: [{ transaction_id: "p1" }],
    }));
    await sync();
    expect(await labels()).toMatchObject({ q1: { category: "gifts", setBy: "user" }, u: { category: "travel", setBy: "user" } });
    expect(await ids()).toEqual(["q1", "u"]);
  });

  it("keeps card payments and transfers out of money in and out", async () => {
    client.accounts.mockResolvedValue([account("chk"), account("card", { type: "credit" }), account("sav", { subtype: "savings" })]);
    const move = (id: string, account_id: string, amount: number, detailed: string) =>
      transaction(id, { account_id, amount, personal_finance_category: { detailed } });
    client.transactionPage.mockResolvedValue(page({
      added: [
        move("pay-out", "chk", 300, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT"),
        move("pay-in", "card", -300, "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT"),
        move("t-out", "chk", 50, "TRANSFER_OUT_ACCOUNT_TRANSFER"),
        move("t-in", "sav", -50, "TRANSFER_IN_ACCOUNT_TRANSFER"),
        transaction("buy", { account_id: "card", amount: 10 }),
      ],
    }));
    await sync();
    const flow = monthlyCashFlow(await readDataFile(dir, ACCOUNTS_FILE), await stored(), await labels());
    expect(flow).toHaveLength(1);
    expect(flow[0]).toMatchObject({ inCents: 0, outCents: 1000 });
  });

  it("running the same sync twice changes only syncedAt", async () => {
    await sync();
    const first = await snapshot(dir);
    await sync(client, item, new Date("2026-04-02T00:00:00.000Z"));
    const second = await snapshot(dir);
    expect(second["sync-state.json"]).toBe(first["sync-state.json"]!.replace("2026-04-01T10:00:00.000Z", "2026-04-02T00:00:00.000Z"));
    expect({ ...second, "sync-state.json": "" }).toEqual({ ...first, "sync-state.json": "" });
  });

  it("writes nothing when something cannot be read", async () => {
    await mkdir(join(dir, "transactions"), { recursive: true });
    await writeFile(join(dir, "transactions", "2026-01.jsonl"), "damaged\n");
    const before = await snapshot(dir);
    await expect(sync()).rejects.toThrow("transactions/2026-01.jsonl is damaged");
    expect(await snapshot(dir)).toEqual(before);
  });

  it("repairs a sync that failed at any write", async () => {
    const seed = async () => {
      client.transactionPage.mockResolvedValue(page({ added: [transaction("p1", { pending: true }), transaction("moves")], next_cursor: "c1" }));
      await sync();
      await actual.writeDataFile(dir, LABELS_FILE, { p1: { category: "gifts", setBy: "user" } });
      client.accounts.mockResolvedValue([account("chk", {}, 1), account("card", { type: "credit" })]);
      client.liabilities.mockResolvedValue({ credit: [{ account_id: "card" }] });
      client.transactionPage.mockResolvedValue(page({
        added: [transaction("q1", { pending_transaction_id: "p1", date: "2026-04-01" }), transaction("s", { personal_finance_category: { detailed: "TRANSFER_OUT_SAVINGS" } })],
        modified: [transaction("moves", { date: "2026-02-01" })],
        removed: [{ transaction_id: "p1" }],
        next_cursor: "c2",
      }));
      vi.mocked(writeDataFile).mockClear();
      vi.mocked(writeTransactions).mockClear();
    };
    const count = () => vi.mocked(writeDataFile).mock.calls.length + vi.mocked(writeTransactions).mock.calls.length;

    await seed();
    await sync();
    const writes = count();
    const wanted = await snapshot(dir);
    // labels, three months, accounts, liabilities, sync state
    expect(writes).toBe(7);

    for (let failAt = 1; failAt <= writes; failAt++) {
      await rm(dir, { recursive: true, force: true });
      client = fakeClient();
      await seed();
      let n = 0;
      vi.mocked(writeDataFile).mockImplementation(async (...args) => {
        if (++n === failAt) throw new Error("disk full");
        return actual.writeDataFile(...args);
      });
      vi.mocked(writeTransactions).mockImplementation(async (...args) => {
        if (++n === failAt) throw new Error("disk full");
        return actual.writeTransactions(...args);
      });
      await expect(sync()).rejects.toThrow("disk full");
      vi.mocked(writeDataFile).mockImplementation(actual.writeDataFile);
      vi.mocked(writeTransactions).mockImplementation(actual.writeTransactions);
      await sync();
      expect(await snapshot(dir), `write ${failAt}`).toEqual(wanted);
    }
  });
});
