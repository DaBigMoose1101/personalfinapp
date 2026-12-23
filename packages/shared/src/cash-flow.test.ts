import { describe, expect, it } from "vitest";
import { monthlyCashFlow, type MonthlyCashFlow } from "./cash-flow.ts";
import type { Account, Category, Label, Transaction } from "./schemas.ts";

function account(id: string, type: Account["type"]): Account {
  return { id, name: id, institution: "Test Bank", type, balanceCents: 0, creditLimitCents: null };
}

const ACCOUNTS = [account("chk", "checking"), account("sav", "savings"), account("card", "credit"), account("loan", "loan")];

function tx(id: string, date: string, amountCents: number, accountId = "chk", pending = false): Transaction {
  return { id, accountId, date, amountCents, description: id, merchant: null, pending, pendingTransactionId: null };
}

const label = (category: Category): Label => ({ category, setBy: "agent" });

function month(name: string, inCents: number, outCents: number): MonthlyCashFlow {
  return { month: name, inCents, outCents, netCents: inCents - outCents };
}

const flow = (transactions: Transaction[], labels: Record<string, Label> = {}) =>
  monthlyCashFlow(ACCOUNTS, transactions, labels);

describe("monthlyCashFlow", () => {
  it("gives nothing for no transactions", () => {
    expect(flow([])).toEqual([]);
  });

  it("adds negative amounts to money out and positive ones to money in", () => {
    const list = [tx("a", "2026-03-01", 5000), tx("b", "2026-03-02", -1200), tx("c", "2026-03-03", -300, "card")];
    expect(flow(list)).toEqual([month("2026-03", 5000, 1500)]);
  });

  it.each(["transfer", "card_payment", "loan_payment"] as const)("ignores both sides of a %s", (category) => {
    const list = [tx("a", "2026-03-01", -4000), tx("b", "2026-03-01", 4000, "card")];
    expect(flow(list, { a: label(category), b: label(category) })).toEqual([month("2026-03", 0, 0)]);
  });

  it("counts other categories, interest included", () => {
    const list = [tx("a", "2026-03-01", -700, "loan"), tx("b", "2026-03-02", 40, "sav")];
    expect(flow(list, { a: label("interest"), b: label("income") })).toEqual([month("2026-03", 40, 700)]);
  });

  it.each(["card", "loan"])("subtracts a refund on the %s account from money out", (id) => {
    const list = [tx("a", "2026-03-01", -1000, "card"), tx("b", "2026-03-02", 300, id)];
    expect(flow(list)).toEqual([month("2026-03", 0, 700)]);
  });

  it("lets money out go negative when refunds exceed spending", () => {
    const list = [tx("a", "2026-03-01", -100, "card"), tx("b", "2026-03-02", 500, "card")];
    expect(flow(list)).toEqual([{ month: "2026-03", inCents: 0, outCents: -400, netCents: 400 }]);
  });

  it("counts a positive amount on a savings or unknown account as money in", () => {
    const list = [tx("a", "2026-03-01", 100, "sav"), tx("b", "2026-03-02", 200, "nowhere")];
    expect(flow(list)).toEqual([month("2026-03", 300, 0)]);
  });

  it("counts pending transactions", () => {
    expect(flow([tx("a", "2026-03-01", -100, "card", true)])).toEqual([month("2026-03", 0, 100)]);
  });

  it("returns every month, newest first, with zeros, across a year boundary", () => {
    const list = [tx("b", "2026-02-10", -20), tx("a", "2025-11-30", -10)];
    expect(flow(list)).toEqual([
      month("2026-02", 0, 20),
      month("2026-01", 0, 0),
      month("2025-12", 0, 0),
      month("2025-11", 0, 10),
    ]);
  });

  it("includes a month with only ignored transactions in the range", () => {
    const list = [tx("a", "2026-03-01", -10), tx("t", "2026-05-01", -4000)];
    expect(flow(list, { t: label("transfer") })).toEqual([
      month("2026-05", 0, 0),
      month("2026-04", 0, 0),
      month("2026-03", 0, 10),
    ]);
  });

  it("treats ids like constructor and __proto__ as unlabeled when there is no label", () => {
    const list = [tx("constructor", "2026-03-01", -10), tx("__proto__", "2026-03-01", -5), tx("toString", "2026-03-01", 3)];
    expect(flow(list)).toEqual([month("2026-03", 3, 15)]);
  });

  it("never returns -0", () => {
    const list = [tx("a", "2026-03-01", -100, "card"), tx("b", "2026-03-02", 100, "card"), tx("c", "2026-03-03", -0)];
    const [only] = flow(list);
    for (const value of [only?.inCents, only?.outCents, only?.netCents]) expect(Object.is(value, 0)).toBe(true);
  });

  it("does not change its inputs", () => {
    const accounts = structuredClone(ACCOUNTS);
    const list = [tx("a", "2026-01-01", -10), tx("b", "2026-03-01", 20)];
    const labels = { a: label("dining") };
    const before = structuredClone({ accounts, list, labels });
    monthlyCashFlow(accounts, list, labels);
    expect({ accounts, list, labels }).toEqual(before);
  });
});
