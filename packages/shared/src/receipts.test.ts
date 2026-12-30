// Spec 022, AC5 and the pure parts of AC9, AC10 and AC12.
import { describe, expect, it } from "vitest";
import {
  candidatesFor,
  possibleDuplicate,
  receiptTransactions,
  settleLabels,
  settleReceipts,
  withinBankDates,
} from "./receipts.ts";
import type { Label, Receipt, Transaction } from "./schemas.ts";

const tx = (id: string, date = "2026-03-10", fields: Partial<Transaction> = {}): Transaction => ({
  id, accountId: "a1", date, amountCents: -2250, description: "SHOP", merchant: "Shop", pending: false,
  pendingTransactionId: null, ...fields,
});
const receipt = (id: string, fields: Partial<Receipt> = {}): Receipt => ({
  id, inboxId: "i", messageId: id, fingerprint: "0".repeat(64), subject: "Receipt", receivedAt: "2026-03-10T12:00:00.000Z",
  merchant: "Shop", amountCents: 2250, date: "2026-03-10", mentionsRefund: false, status: "open", transactionId: null,
  declinedIds: [], ...fields,
});
const attached = (id: string, transactionId: string, fields: Partial<Receipt> = {}) =>
  receipt(id, { status: "attached", transactionId, ...fields });
const state = (receipts: Receipt[]) => receipts.map((r) => [r.id, r.status, r.transactionId]);
const freeze = <T>(value: T): T => {
  if (value !== null && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};

describe("candidatesFor", () => {
  const ids = (bank: Transaction[], fields: Partial<Receipt> = {}, taken: string[] = []) =>
    candidatesFor(receipt("r", fields), bank, new Set(taken)).map((t) => t.id);

  it("takes the window from 5 days before to 10 days after, sorted by date then id", () => {
    const bank = [tx("late", "2026-03-20"), tx("tooLate", "2026-03-21"), tx("b", "2026-03-05"), tx("a", "2026-03-05"), tx("early", "2026-03-04")];
    expect(ids(bank)).toEqual(["a", "b", "late"]);
  });

  it("crosses months and years", () => {
    expect(ids([tx("x", "2025-12-28")], { date: "2026-01-02" })).toEqual(["x"]);
  });

  it("leaves out inflows and other amounts, and keeps pending ones and transfers", () => {
    const bank = [tx("in", "2026-03-10", { amountCents: 2250 }), tx("other", "2026-03-10", { amountCents: -2251 }),
      tx("p", "2026-03-10", { pending: true }), tx("t", "2026-03-10", { description: "TRANSFER" })];
    expect(ids(bank)).toEqual(["p", "t"]);
  });

  it("leaves out taken and declined ones, also a declined pending one once posted", () => {
    const bank = [tx("a"), tx("b"), tx("c", "2026-03-10", { pendingTransactionId: "p1" }), tx("d")];
    expect(ids(bank, { declinedIds: ["b", "p1"] }, ["a"])).toEqual(["d"]);
  });
});

describe("settleReceipts", () => {
  it("attaches a single match and leaves several or none", () => {
    expect(state(settleReceipts([receipt("r")], [tx("t1")]))).toEqual([["r", "attached", "t1"]]);
    expect(state(settleReceipts([receipt("r")], [tx("t1"), tx("t2")]))).toEqual([["r", "open", null]]);
    expect(state(settleReceipts([receipt("r")], []))).toEqual([["r", "open", null]]);
    expect(state(settleReceipts([receipt("r", { status: "approved" })], []))).toEqual([["r", "approved", null]]);
    expect(state(settleReceipts([receipt("r", { status: "rejected" })], [tx("t1")]))).toEqual([["r", "rejected", null]]);
  });

  it("opens an approved receipt with several matches", () => {
    expect(state(settleReceipts([receipt("r", { status: "approved" })], [tx("t1"), tx("t2")]))).toEqual([["r", "open", null]]);
  });

  it("lets two receipts share two identical transactions once one is picked", () => {
    const bank = [tx("t1"), tx("t2")];
    expect(state(settleReceipts([receipt("a"), receipt("b")], bank))).toEqual([["a", "open", null], ["b", "open", null]]);
    expect(state(settleReceipts([attached("a", "t2"), receipt("b")], bank))).toEqual([["a", "attached", "t2"], ["b", "attached", "t1"]]);
  });

  it("settles approved receipts before open ones, and repeats until nothing changes", () => {
    expect(state(settleReceipts([receipt("o"), receipt("a", { status: "approved" })], [tx("t1")]))).toEqual(
      [["o", "open", null], ["a", "attached", "t1"]]);
    const receipts = [receipt("wide"), receipt("narrow", { declinedIds: ["t2"] })];
    expect(state(settleReceipts(receipts, [tx("t1"), tx("t2")]))).toEqual(
      [["wide", "attached", "t2"], ["narrow", "attached", "t1"]]);
  });

  it("follows pending to posted, even when the amount changed", () => {
    const posted = tx("q", "2026-03-11", { pendingTransactionId: "p", amountCents: -2900 });
    expect(state(settleReceipts([attached("r", "p")], [posted]))).toEqual([["r", "attached", "q"]]);
  });

  it("reopens a receipt whose transaction is gone, then matches again", () => {
    expect(state(settleReceipts([attached("r", "gone")], []))).toEqual([["r", "open", null]]);
    expect(state(settleReceipts([attached("r", "gone")], [tx("t1")]))).toEqual([["r", "attached", "t1"]]);
  });

  it("does not move onto a transaction another receipt has", () => {
    const posted = tx("q", "2026-03-10", { pendingTransactionId: "p" });
    const result = settleReceipts([attached("a", "p"), attached("b", "q")], [posted]);
    expect(state(result)).toEqual([["a", "open", null], ["b", "attached", "q"]]);
  });

  it("changes no input and is idempotent", () => {
    const receipts = freeze([attached("a", "p"), receipt("b"), receipt("c", { status: "approved", amountCents: 100 })]);
    const bank = freeze([tx("q", "2026-03-10", { pendingTransactionId: "p" }), tx("t1")]);
    const once = settleReceipts(receipts, bank);
    expect(state(once)).toEqual([["a", "attached", "q"], ["b", "attached", "t1"], ["c", "approved", null]]);
    expect(settleReceipts(once, bank)).toEqual(once);
  });
});

describe("settleLabels", () => {
  const user: Label = { category: "dining", setBy: "user" };
  const agent: Label = { category: "shopping", setBy: "agent" };
  const key = "email-expense-r";
  const run = (labels: Record<string, Label>, r: Receipt) => settleLabels(freeze(labels), freeze([r]));

  it("moves the label of an attached receipt and drops the old key", () => {
    expect(run({ [key]: agent, other: user }, attached("r", "t1"))).toEqual({ other: user, t1: agent });
    expect(run({ [key]: user, t1: agent }, attached("r", "t1"))).toEqual({ t1: user });
  });

  it("never replaces a user's label", () => {
    expect(run({ [key]: agent, t1: user }, attached("r", "t1"))).toEqual({ t1: user });
    expect(run({ [key]: { category: "fees", setBy: "user" }, t1: user }, attached("r", "t1"))).toEqual({ t1: user });
    expect(run({ [key]: agent, t1: { category: "fees", setBy: "agent" } }, attached("r", "t1"))).toEqual({ t1: { category: "fees", setBy: "agent" } });
  });

  it("keeps a label under an id no receipt has", () => {
    expect(run({ "email-expense-other": user }, receipt("r"))).toEqual({ "email-expense-other": user });
  });

  it("drops a rejected one and keeps a waiting one", () => {
    expect(run({ [key]: user }, receipt("r", { status: "rejected" }))).toEqual({});
    expect(run({ [key]: user }, receipt("r", { status: "approved" }))).toEqual({ [key]: user });
    expect(run({ [key]: user }, receipt("r"))).toEqual({ [key]: user });
    expect(run({ t9: user }, attached("r", "constructor"))).toEqual({ t9: user });
    expect(run({ [key]: user }, attached("r", "constructor"))).toEqual({ constructor: user });
  });
});

describe("receiptTransactions", () => {
  it("makes one outflow per approved receipt only", () => {
    const receipts = [receipt("o"), receipt("a", { status: "approved" }), attached("x", "t1"), receipt("n", { status: "rejected" })];
    expect(receiptTransactions(receipts)).toStrictEqual([{
      id: "email-expense-a", accountId: "email-receipts", date: "2026-03-10", amountCents: -2250, description: "Email receipt",
      merchant: "Shop", pending: false, pendingTransactionId: null,
    }]);
  });
});

describe("possibleDuplicate", () => {
  const one = receipt("r");
  it.each([
    ["2026-03-20", 2250, "open", true],
    ["2026-02-28", 2250, "attached", true],
    ["2026-03-21", 2250, "open", false],
    ["2026-02-27", 2250, "open", false],
    ["2026-03-10", 2251, "open", false],
    ["2026-03-10", 2250, "rejected", false],
  ] as const)("%s %i %s is %s", (date, amountCents, status, expected) => {
    const other = receipt("o", { date, amountCents, status, transactionId: status === "attached" ? "t" : null });
    expect(possibleDuplicate(one, [one, other])).toBe(expected);
  });
  it("is false alone", () => expect(possibleDuplicate(one, [one])).toBe(false));
});

describe("withinBankDates", () => {
  const expense = (id: string, date: string) => tx(id, date, { accountId: "email-receipts" });
  const data = (transactions: Transaction[]) => ({ accounts: [], transactions, labels: {} });

  it("leaves out expenses outside the bank's dates, keeping the order", () => {
    const transactions = [expense("after", "2026-03-11"), tx("new", "2026-03-10"), expense("in", "2026-03-05"),
      expense("edge", "2026-03-10"), tx("old", "2026-03-01"), expense("first", "2026-03-01"), expense("before", "2026-02-28")];
    expect(withinBankDates(data(transactions)).transactions.map((t) => t.id)).toEqual(["new", "in", "edge", "old", "first"]);
  });

  it("leaves out every expense without bank data", () => {
    expect(withinBankDates(data([expense("e", "2026-03-01")])).transactions).toEqual([]);
  });
});
