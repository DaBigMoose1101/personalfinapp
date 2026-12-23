import { describe, expect, it } from "vitest";
import { cashFlowInput, moneyFlowInput, transactionsInput } from "./agent-inputs.ts";
import {
  accountsReport,
  cashFlowReport,
  categoriesReport,
  moneyFlowReport,
  ReportInputError,
  spendingByMonth,
  transactionsReport,
  type DataSet,
  type Group,
} from "./reports.ts";
import type { Account, Category, Transaction } from "./schemas.ts";

function account(id: string, type: Account["type"], balanceCents = 0, creditLimitCents: number | null = null): Account {
  return { id, name: `${id} name`, institution: "Test Bank", type, balanceCents, creditLimitCents };
}

const ACCOUNTS = [
  account("chk", "checking", 500_000),
  account("card", "credit", -123_456, 1_000_000),
  account("sav", "savings", 250_000),
  account("loan", "loan", -900_000),
];

function tx(id: string, date: string, amountCents: number, more: Partial<Transaction> = {}): Transaction {
  return {
    id, accountId: "chk", date, amountCents, description: id, merchant: null, pending: false,
    pendingTransactionId: null, ...more,
  };
}

function data(transactions: Transaction[], categories: Record<string, Category> = {}, accounts = ACCOUNTS): DataSet {
  const labels = Object.fromEntries(Object.entries(categories).map(([id, category]) => [id, { category, setBy: "user" as const }]));
  return { accounts, transactions, labels };
}

const EMPTY: DataSet = { accounts: [], transactions: [], labels: {} };
const ZERO = { in: "$0.00", out: "$0.00", net: "$0.00" };

const list = (d: DataSet, input: Record<string, unknown> = {}) => transactionsReport(d, transactionsInput.parse(input));
const ids = (d: DataSet, input: Record<string, unknown> = {}) => list(d, input).transactions.map((t) => t.id);
const flow = (d: DataSet, input: Record<string, unknown> = {}) => moneyFlowReport(d, moneyFlowInput.parse(input));
const months = (d: DataSet, input: Record<string, unknown> = {}) => cashFlowReport(d, cashFlowInput.parse(input));

describe("accountsReport", () => {
  it("lists balances in file order with cash, owed and net", () => {
    const d = data([tx("b", "2026-03-05", 1), tx("a", "2025-04-01", 1), tx("c", "2026-01-01", 1)]);
    const report = accountsReport(d);
    expect(report.totals).toEqual({ cash: "$7,500.00", owed: "$10,234.56", net: "-$2,734.56" });
    expect(report.transactionDates).toEqual({ from: "2025-04-01", to: "2026-03-05" });
    expect(report.accounts.map((a) => a.id)).toEqual(["chk", "card", "sav", "loan"]);
    expect(report.accounts[1]).toEqual({
      id: "card", type: "credit", balance: "-$1,234.56", creditLimit: "$10,000.00",
      untrusted: { name: "card name", institution: "Test Bank" },
    });
    expect(report.accounts[0]!.creditLimit).toBeNull();
  });

  it("cleans names and institutions, and keeps them only inside untrusted", () => {
    const d = data([], {}, [{ ...account("a", "checking"), name: "Pay\n12345678", institution: "Bank\u200bOne" }]);
    expect(accountsReport(d).accounts[0]).toEqual({
      id: "a", type: "checking", balance: "$0.00", creditLimit: null,
      untrusted: { name: "Pay [number]", institution: "Bank One" },
    });
  });

  it("handles an empty data set", () => {
    expect(accountsReport(EMPTY)).toEqual({
      totals: { cash: "$0.00", owed: "$0.00", net: "$0.00" }, transactionDates: null, accounts: [],
    });
  });
});

describe("transactionsReport", () => {
  const d = data(
    [
      tx("a", "2026-01-10", -1000, { merchant: "Corner Cafe", description: "CARD CORNER CAFE" }),
      tx("b", "2026-01-20", -2000, { accountId: "card", merchant: "Big Grocer", description: "BIG GROCER .*", pending: true }),
      tx("c", "2026-02-01", 500_000, { description: "PAYROLL ACME" }),
      tx("d", "2026-02-01", -30_000, { description: "TO SAVINGS" }),
      tx("e", "2026-02-15", 700, { accountId: "card", merchant: "Big Grocer", description: "REFUND" }),
      tx("constructor", "2026-02-20", -5, { description: "odd id" }),
    ],
    { a: "dining", b: "groceries", c: "income", d: "transfer", e: "groceries" },
  );

  it("gives rows newest first by date then id, with every field", () => {
    const report = list(d);
    expect(report.total).toBe(6);
    expect(report.nextOffset).toBeNull();
    expect(report.transactions.map((t) => t.id)).toEqual(["constructor", "e", "d", "c", "b", "a"]);
    expect(report.transactions[4]).toEqual({
      id: "b", date: "2026-01-20", accountId: "card", amount: "-$20.00", category: "groceries", pending: true,
      untrusted: { merchant: "Big Grocer", description: "BIG GROCER .*" },
    });
    expect(report.transactions[0]!.category).toBeNull();
    // out: 10 + 20 - 7 + 0.05; the transfer is left out.
    expect(report.totals).toEqual({ in: "$5,000.00", out: "$23.05", net: "$4,976.95" });
  });

  it("compares ids as plain strings", () => {
    expect(ids(data([tx("B", "2026-01-01", 1), tx("a", "2026-01-01", 1), tx("b", "2026-01-01", 1)]))).toEqual(["b", "a", "B"]);
  });

  it.each<[Record<string, unknown>, string[]]>([
    [{ from: "2026-02-01" }, ["constructor", "e", "d", "c"]],
    [{ to: "2026-01-20" }, ["b", "a"]],
    [{ from: "2026-01-20", to: "2026-02-01" }, ["d", "c", "b"]],
    [{ accountId: "card" }, ["e", "b"]],
    [{ category: "groceries" }, ["e", "b"]],
    [{ category: "unlabeled" }, ["constructor"]],
    [{ search: "GROCER big" }, ["e", "b"]],
    [{ search: "grocer refund" }, ["e"]],
    [{ search: ".*" }, ["b"]],
    [{ search: "   " }, ["constructor", "e", "d", "c", "b", "a"]],
    [{ search: "nothing" }, []],
    [{ accountId: "card", category: "groceries", search: "grocer", from: "2026-02-01" }, ["e"]],
  ])("filters by %j", (input, expected) => {
    expect(ids(d, input)).toEqual(expected);
    expect(list(d, input).total).toBe(expected.length);
  });

  it("searches the cleaned text, not the raw text", () => {
    const masked = data([tx("a", "2026-01-01", -1, { description: "REF 123456789" })]);
    expect(ids(masked, { search: "123456789" })).toEqual([]);
    expect(ids(masked, { search: "[number]" })).toEqual(["a"]);
  });

  it("cleans merchant and description, and makes a blank merchant null", () => {
    const report = list(data([tx("a", "2026-01-01", -1, { merchant: "\u200b\n", description: "PAY\n4111111111111111" })]));
    expect(report.transactions[0]!.untrusted).toEqual({ merchant: null, description: "PAY [number]" });
  });

  it("pages with no gaps or repeats, with totals over all matches", () => {
    const many = data(Array.from({ length: 60 }, (_, i) => tx(`t${String(i).padStart(2, "0")}`, "2026-01-01", -100)));
    expect(list(many).transactions).toHaveLength(25);
    const seen: string[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const page = list(many, { offset, limit: 20 });
      expect(page.total).toBe(60);
      expect(page.totals).toEqual({ in: "$0.00", out: "$60.00", net: "-$60.00" });
      seen.push(...page.transactions.map((t) => t.id));
      offset = page.nextOffset;
    }
    expect(seen).toEqual(many.transactions.map((t) => t.id).reverse());
    expect(list(many, { offset: 35 }).nextOffset).toBeNull();
    expect(list(many, { offset: 34 }).nextOffset).toBe(59);
    const past = list(many, { offset: 1000 });
    expect([past.total, past.nextOffset, past.transactions]).toEqual([60, null, []]);
  });

  it("refuses an account that does not exist", () => {
    expect(() => list(d, { accountId: "none" })).toThrow(ReportInputError);
    expect(() => list(d, { accountId: "none" })).toThrow("No account has that id");
    expect(() => list(d, { accountId: "constructor" })).toThrow(ReportInputError);
    expect(list(d, { accountId: "sav" }).total).toBe(0);
  });

  it("handles an empty data set", () => {
    expect(list(EMPTY)).toEqual({ total: 0, totals: ZERO, nextOffset: null, transactions: [] });
  });

  it("does not change its inputs", () => {
    const before = structuredClone(d);
    list(d, { search: "cafe" });
    expect(d).toEqual(before);
  });
});

describe("cashFlowReport", () => {
  const d = data([tx("a", "2025-01-10", -100), tx("b", "2026-01-10", 5000), tx("c", "2026-03-10", -700)]);

  it("keeps the newest 12 months, with totals for those only", () => {
    const report = months(d);
    expect(report.months).toHaveLength(12);
    expect(report.months[0]).toEqual({ month: "2026-03", in: "$0.00", out: "$7.00", net: "-$7.00" });
    expect(report.months[11]!.month).toBe("2025-04");
    expect(report.earlierMonths).toBe(3);
    expect(report.totals).toEqual({ in: "$50.00", out: "$7.00", net: "$43.00" });
  });

  it("drops months after toMonth and counts the older ones left out", () => {
    const report = months(d, { toMonth: "2026-02", months: 2 });
    expect(report.months.map((m) => m.month)).toEqual(["2026-02", "2026-01"]);
    expect(report.earlierMonths).toBe(12);
    expect(report.totals).toEqual({ in: "$50.00", out: "$0.00", net: "$50.00" });
  });

  it("gives nothing for a month before the data, or no data", () => {
    const nothing = { totals: ZERO, earlierMonths: 0, months: [] };
    expect(months(d, { toMonth: "2024-12" })).toEqual(nothing);
    expect(months(EMPTY)).toEqual(nothing);
  });
});

describe("moneyFlowReport", () => {
  const spend = (id: string, merchant: string | null, cents: number, more: Partial<Transaction> = {}) =>
    tx(id, "2026-02-10", -cents, { merchant, ...more });
  const names = (groups: Group[]) => groups.map((g) => g.untrusted?.merchant);

  const d = data(
    [
      spend("a", "Cafe", 1000),
      spend("b", "Grocer", 6000),
      spend("c", null, 2000),
      spend("e", "Grocer", -1000, { accountId: "card" }),
      tx("p", "2026-02-01", 30_000, { merchant: "Acme" }),
      tx("q", "2026-02-15", 10_000, { description: "DEPOSIT" }),
      tx("t", "2026-03-01", -99_999),
    ],
    { a: "dining", b: "groceries", e: "groceries", p: "income", q: "income", t: "transfer" },
  );

  it("sums what comes in by merchant and what goes out by category", () => {
    expect(flow(d)).toEqual({
      period: { from: "2026-02-01", to: "2026-03-01" },
      totals: { in: "$400.00", out: "$80.00", net: "$320.00" },
      comesFrom: {
        groups: [
          { untrusted: { merchant: "Acme" }, amount: "$300.00", share: "75.0%", count: 1 },
          { untrusted: { merchant: null }, amount: "$100.00", share: "25.0%", count: 1 },
        ],
        rest: null,
      },
      goesTo: {
        groups: [
          { category: "groceries", amount: "$50.00", share: "62.5%", count: 2 },
          { category: null, amount: "$20.00", share: "25.0%", count: 1 },
          { category: "dining", amount: "$10.00", share: "12.5%", count: 1 },
        ],
        rest: null,
      },
    });
  });

  it("groups what goes out by merchant when asked, leaving comesFrom the same", () => {
    const report = flow(d, { groupBy: "merchant" });
    expect(names(report.goesTo.groups)).toEqual(["Grocer", null, "Cafe"]);
    expect(report.goesTo.groups[0]).toEqual({ untrusted: { merchant: "Grocer" }, amount: "$50.00", share: "62.5%", count: 2 });
    expect(report.comesFrom).toEqual(flow(d).comesFrom);
  });

  it("limits each side and sums the rest", () => {
    const report = flow(d, { limit: 1 });
    expect(report.goesTo.groups.map((g) => g.category)).toEqual(["groceries"]);
    expect(report.goesTo.rest).toEqual({ groups: 2, count: 2, amount: "$30.00" });
    expect(report.comesFrom.rest).toEqual({ groups: 1, count: 1, amount: "$100.00" });
    expect(report.totals).toEqual(flow(d).totals);
  });

  it("lists 20 groups by default", () => {
    const many = data(Array.from({ length: 22 }, (_, i) => spend(`t${i}`, `M${i}`, 100)));
    const report = flow(many, { groupBy: "merchant" });
    expect(report.goesTo.groups).toHaveLength(20);
    expect(report.goesTo.rest).toEqual({ groups: 2, count: 2, amount: "$2.00" });
  });

  it("orders ties by name as plain strings, with null last", () => {
    const tied = data([spend("1", null, 100), spend("2", "b", 100), spend("3", "B", 100), spend("4", "a", 100)]);
    expect(names(flow(tied, { groupBy: "merchant" }).goesTo.groups)).toEqual(["B", "a", "b", null]);
  });

  it("puts a larger null group before smaller named ones", () => {
    const report = flow(data([spend("1", null, 500), spend("2", "a", 100)]), { groupBy: "merchant" });
    expect(names(report.goesTo.groups)).toEqual([null, "a"]);
  });

  it("groups merchants by cleaned text, and treats odd names as plain text", () => {
    const report = flow(
      data([
        spend("1", "Shop\n12345678", 100), spend("2", "Shop 87654321", 100),
        spend("3", "__proto__", 50), spend("4", "constructor", 25), spend("5", "\u200b", 10), spend("6", null, 10),
      ]),
      { groupBy: "merchant" },
    );
    expect(names(report.goesTo.groups)).toEqual(["Shop [number]", "__proto__", "constructor", null]);
    expect(report.goesTo.groups.map((g) => g.count)).toEqual([2, 1, 1, 2]);
  });

  it("gives a null share when a side's total is zero or negative", () => {
    const refunds = data([spend("1", "A", 100), spend("2", "B", -300, { accountId: "card" })]);
    const report = flow(refunds, { groupBy: "merchant" });
    expect(report.goesTo.groups).toEqual([
      { untrusted: { merchant: "A" }, amount: "$1.00", share: null, count: 1 },
      { untrusted: { merchant: "B" }, amount: "-$3.00", share: null, count: 1 },
    ]);
    expect(report.totals).toEqual({ in: "$0.00", out: "-$2.00", net: "$2.00" });
    const even = data([spend("1", "A", 100), spend("2", "B", -100, { accountId: "card" })]);
    expect(flow(even, { groupBy: "merchant" }).goesTo.groups.map((g) => g.share)).toEqual([null, null]);
  });

  it("never writes a share as -0.0%", () => {
    const tiny = data([spend("1", "A", 10_000_000), spend("2", "B", -100, { accountId: "card" })]);
    expect(flow(tiny, { groupBy: "merchant" }).goesTo.groups.map((g) => g.share)).toEqual(["100.0%", "0.0%"]);
  });

  it("uses only the dates asked for, and counts ignored ones in the period", () => {
    const report = flow(d, { from: "2026-02-12", to: "2026-03-31" });
    expect(report.period).toEqual({ from: "2026-02-15", to: "2026-03-01" });
    expect(report.totals).toEqual({ in: "$100.00", out: "$0.00", net: "$100.00" });
    expect(report.goesTo).toEqual({ groups: [], rest: null });
  });

  it("finds the period in data that is not in date order", () => {
    const unordered = data([tx("a", "2026-05-01", 1), tx("b", "2026-01-01", 1), tx("c", "2026-03-01", 1)]);
    expect(flow(unordered).period).toEqual({ from: "2026-01-01", to: "2026-05-01" });
  });

  it("handles an empty data set and an empty range", () => {
    const empty = { period: null, totals: ZERO, comesFrom: { groups: [], rest: null }, goesTo: { groups: [], rest: null } };
    expect(flow(EMPTY)).toEqual(empty);
    expect(flow(d, { from: "2027-01-01" })).toEqual(empty);
  });

  it("does not change its inputs", () => {
    const before = structuredClone(d);
    flow(d, { groupBy: "merchant", limit: 1 });
    expect(d).toEqual(before);
  });
});

describe("spendingByMonth", () => {
  it("gives each month's spending by category, newest first, empty months included", () => {
    const d = data(
      [tx("a", "2026-01-31", -500), tx("b", "2026-03-01", -200), tx("c", "2026-03-02", -100), tx("r", "2026-03-03", 50, { accountId: "card" })],
      { a: "dining", b: "shopping", r: "shopping" },
    );
    expect(spendingByMonth(d)).toEqual([
      {
        month: "2026-03",
        total: "$2.50",
        groups: [
          { category: "shopping", amount: "$1.50", share: "60.0%", count: 2 },
          { category: null, amount: "$1.00", share: "40.0%", count: 1 },
        ],
      },
      { month: "2026-02", total: "$0.00", groups: [] },
      { month: "2026-01", total: "$5.00", groups: [{ category: "dining", amount: "$5.00", share: "100.0%", count: 1 }] },
    ]);
  });

  it("gives [] without data", () => {
    expect(spendingByMonth(EMPTY)).toEqual([]);
  });
});

describe("categoriesReport", () => {
  const merchants = Array.from({ length: 201 }, (_, i) => `M${String(i).padStart(3, "0")}`);
  const sources = {
    transactions: merchants.map((merchant, i) => tx(`t${i}`, "2026-01-01", -1, { merchant })),
    labels: Object.fromEntries(merchants.map((_, i) => [`t${i}`, { category: "Kids", setBy: "user" as const }])),
    rules: {},
  };

  it("gives the categories and the user's choices, with merchants marked untrusted", () => {
    const report = categoriesReport(sources, ["Kids"], {});
    expect(report.builtIn).toHaveLength(18);
    expect(report.yours).toEqual(["Kids"]);
    expect(report.totalMerchants).toBe(201);
    expect(report.merchants).toHaveLength(200);
    expect(report.merchants[0]).toEqual({
      use: "Kids", conflicting: false, rule: null, yourChoices: [{ category: "Kids", count: 1 }],
      untrusted: { merchant: "M000" },
    });
  });

  it("gives one merchant on request", () => {
    expect(categoriesReport(sources, [], { merchant: "M200" }).merchants.map((m) => m.untrusted.merchant)).toEqual(["M200"]);
    expect(categoriesReport(sources, [], { merchant: "constructor" })).toMatchObject({ totalMerchants: 0, merchants: [] });
  });
});
