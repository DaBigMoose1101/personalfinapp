import { describe, expect, it } from "vitest";
import { MAX_GOALS, spentByCategory } from "./plans.ts";
import type { DataSet } from "./reports.ts";
import type { Category, Transaction } from "./schemas.ts";

const tx = (id: string, amountCents: number, accountId = "chk", date = "2026-12-05"): Transaction => ({
  id, accountId, date, amountCents, description: id, merchant: null, pending: false, pendingTransactionId: null,
});
const account = (id: string, type: "checking" | "credit") => ({
  id, name: id, institution: "B", type, balanceCents: 0, creditLimitCents: null,
});

function data(rows: [Transaction, Category | null][]): DataSet {
  return {
    accounts: [account("chk", "checking"), account("card", "credit")],
    transactions: rows.map(([t]) => t),
    labels: Object.fromEntries(
      rows.filter(([, c]) => c !== null).map(([t, c]) => [t.id, { category: c!, setBy: "user" as const }]),
    ),
  };
}

describe("spentByCategory", () => {
  it("sums the month's money out per category, with refunds, skipping the rest", () => {
    const spent = spentByCategory(data([
      [tx("a", -1000), "dining"],
      [tx("b", -500, "card"), "dining"],
      [tx("c", 200, "card"), "dining"],
      [tx("d", -100), "travel"],
      [tx("e", 400, "card"), "travel"],
      [tx("f", -900), null],
      [tx("constructor", -900), null],
      [tx("g", -700), "transfer"],
      [tx("h", 700), "income"],
      [tx("i", -50, "chk", "2026-11-30"), "dining"],
      [tx("j", -25), "constructor"],
      [tx("k", -300), "fees"],
      [tx("l", 300, "card"), "fees"],
      [tx("m", 0), "health"],
    ]), "2026-12");
    expect([...spent].sort()).toEqual([["constructor", 25], ["dining", 1300], ["fees", 0], ["travel", -300]]);
    expect(Object.is(spent.get("fees"), 0)).toBe(true);
    expect(MAX_GOALS).toBe(20);
  });

  it("gives an empty map for null or a month without transactions", () => {
    const set = data([[tx("a", -1000), "dining"]]);
    expect(spentByCategory(set, null).size).toBe(0);
    expect(spentByCategory(set, "2026-10").size).toBe(0);
  });
});
