import type { OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { describe, expect, it } from "vitest";
import { searchTransactions } from "./search.ts";

const ACCOUNTS: Account[] = [
  { id: "chk", name: "Everyday Checking", institution: "Bank", type: "checking", balanceCents: 0, creditLimitCents: null },
  { id: "card", name: "Rewards Card", institution: "Bank", type: "credit", balanceCents: 0, creditLimitCents: null },
];

function tx(id: string, fields: Partial<OverviewTransaction>): OverviewTransaction {
  return {
    id, accountId: "chk", date: "2026-03-05", amountCents: -100, description: "", merchant: null,
    pending: false, pendingTransactionId: null, receipt: null, category: null, ...fields,
  };
}

const rent = tx("rent", { amountCents: -165000, description: "ACH APTS 0101", merchant: "Birchwood Apartments", category: "housing", date: "2026-01-01" });
const pay = tx("pay", { accountId: "card", amountCents: 140000, description: "ONLINE CARD PAYMENT", category: "card_payment", date: "2025-12-15" });
const odd = tx("odd", { accountId: "gone", description: "a.*b (x) [y]", amountCents: -999 });
const ALL = [rent, pay, odd];

const search = (query: string) => searchTransactions(ALL, ACCOUNTS, query).map((t) => t.id);

describe("searchTransactions", () => {
  it.each([
    ["merchant", "birchwood", ["rent"]],
    ["description", "ONLINE", ["pay"]],
    ["account name", "rewards", ["pay"]],
    ["category label", "card payment", ["pay"]],
    ["null category label", "unlabeled", ["odd"]],
    ["ISO date", "2025-12-15", ["pay"]],
    ["part of an ISO date", "2026-", ["rent", "odd"]],
    ["formatted date", "Jan", ["rent"]],
    ["formatted day and year", "Dec 15, 2025", ["pay"]],
    ["formatted amount", "$1,650.00", ["rent"]],
    ["negative formatted amount", "-$9.99", ["odd"]],
    ["plain amount", "-1650.00", ["rent"]],
    ["plain positive amount", "1400.00", ["pay"]],
  ])("searches the %s", (_field, query, ids) => {
    expect(search(query)).toEqual(ids);
  });

  it("ignores letter case", () => {
    expect(search("bIrChWoOd")).toEqual(["rent"]);
    expect(search("EVERYDAY")).toEqual(["rent"]);
  });

  it("needs every word, in any field and any order", () => {
    expect(search("  housing   birchwood\t1650 ")).toEqual(["rent"]);
    expect(search("birchwood rewards")).toEqual([]);
  });

  it("does not let a word span two fields", () => {
    expect(search("ApartmentsACH")).toEqual([]);
  });

  it("returns everything, in order, for a blank query", () => {
    expect(search("")).toEqual(["rent", "pay", "odd"]);
    expect(search("   \t ")).toEqual(["rent", "pay", "odd"]);
  });

  it("takes words as plain text", () => {
    expect(search(".*")).toEqual(["odd"]);
    expect(search("(x)")).toEqual(["odd"]);
    expect(search("[")).toEqual(["odd"]);
    expect(search("b.rchwood")).toEqual([]);
  });

  it("copes with null merchant and category and an unknown account", () => {
    expect(search("null")).toEqual([]);
    expect(search("undefined")).toEqual([]);
    expect(search("a.*b")).toEqual(["odd"]);
  });
});
