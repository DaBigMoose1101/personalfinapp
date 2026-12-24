// Spec 016, AC2, AC3, AC4, AC6: the export tables and their CSV form.
import { describe, expect, it } from "vitest";
import { centsToDecimal, EXPORT_DATA_SETS, exportFileName, exportTable, toCsv, type ExportSource, type Table } from "./export.ts";
import type { Account, Transaction } from "./schemas.ts";

const account = (id: string, fields: Partial<Account> = {}): Account => ({
  id, name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null, ...fields,
});
const tx = (id: string, date: string, amountCents: number, fields: Partial<Transaction> = {}): Transaction => ({
  id, accountId: "chk", date, amountCents, description: `TEXT ${id}`, merchant: "Shop", pending: false, pendingTransactionId: null, ...fields,
});
const empty = (): ExportSource => ({ data: { accounts: [], transactions: [], labels: {} }, debts: [], budgets: {}, goals: {}, rules: {} });

const source = (): ExportSource => ({
  data: {
    accounts: [
      account("chk"),
      account("card", { name: "Card 123456789012", institution: "Big\u0007 Bank", type: "credit", balanceCents: -2500, creditLimitCents: 100000 }),
    ],
    transactions: [
      tx("a", "2026-01-05", -1000),
      tx("constructor", "2026-02-01", -300, { merchant: null, description: "PAY 123456789012 NOW" }),
      tx("z", "2026-02-01", 100, { accountId: "card", merchant: "constructor", pending: true }),
      tx("m", "2026-02-03", -700, { accountId: "gone" }),
      tx("t", "2026-02-04", -999),
      tx("i", "2026-02-05", 5000),
    ],
    labels: {
      a: { category: "dining", setBy: "user" },
      z: { category: "dining", setBy: "agent" },
      m: { category: "shopping", setBy: "agent" },
      t: { category: "transfer", setBy: "agent" },
      i: { category: "income", setBy: "agent" },
    },
  },
  debts: [
    { accountId: "card", name: "Card 123456789012", owedCents: 2500, aprPercent: 22.99, minimumCents: 500, lenderApr: true, lenderMinimum: true },
    { accountId: "loan", name: "Loan", owedCents: 100, aprPercent: null, minimumCents: null, lenderApr: false, lenderMinimum: false },
  ],
  budgets: { shopping: 2000, dining: 45000 },
  goals: { vacation: { targetCents: 500000, targetDate: "2027-06-01" }, constructor: { targetCents: 100, targetDate: null } },
  rules: { zed: "fees", constructor: "dining" },
});

const col = (name: string, kind: string) => ({ name, kind });
const t = (name: string) => col(name, "text");
const m = (name: string) => col(name, "money");

const EXPECTED: Record<string, Table["columns"]> = {
  transactions: [col("Date", "date"), t("Account"), t("Institution"), t("Merchant"), t("Description"), t("Category"), m("Amount"), t("Pending")] as Table["columns"],
  accounts: [t("Account"), t("Institution"), t("Type"), m("Balance"), m("Credit limit")] as Table["columns"],
  debts: [t("Account"), m("Owed"), col("Yearly rate %", "number"), m("Minimum payment")] as Table["columns"],
  "cash-flow": [t("Month"), m("Money in"), m("Money out"), m("Net")] as Table["columns"],
  spending: [t("Month"), t("Category"), m("Amount"), col("Transactions", "number")] as Table["columns"],
  budgets: [t("Category"), m("Monthly limit")] as Table["columns"],
  goals: [t("Goal"), m("Target amount"), col("Target date", "date")] as Table["columns"],
  rules: [t("Merchant"), t("Category")] as Table["columns"],
};

describe("exportTable", () => {
  it("has the eight data sets, each with its columns, and no rows without data", () => {
    expect([...EXPORT_DATA_SETS].sort()).toEqual(Object.keys(EXPECTED).sort());
    for (const set of EXPORT_DATA_SETS) expect(exportTable(empty(), set), set).toEqual({ columns: EXPECTED[set], rows: [] });
  });

  it("lists transactions newest first, cleaned, without ids", () => {
    expect(exportTable(source(), "transactions").rows).toEqual([
      ["2026-02-05", "Checking", "Test Bank", "Shop", "TEXT i", "income", 5000, "No"],
      ["2026-02-04", "Checking", "Test Bank", "Shop", "TEXT t", "transfer", -999, "No"],
      ["2026-02-03", null, null, "Shop", "TEXT m", "shopping", -700, "No"],
      ["2026-02-01", "Card [number]", "Big Bank", "constructor", "TEXT z", "dining", 100, "Yes"],
      ["2026-02-01", "Checking", "Test Bank", null, "PAY [number] NOW", "unlabeled", -300, "No"],
      ["2026-01-05", "Checking", "Test Bank", "Shop", "TEXT a", "dining", -1000, "No"],
    ]);
  });

  it("lists accounts and debts as given", () => {
    expect(exportTable(source(), "accounts").rows).toEqual([
      ["Checking", "Test Bank", "checking", 500, null],
      ["Card [number]", "Big Bank", "credit", -2500, 100000],
    ]);
    expect(exportTable(source(), "debts").rows).toEqual([["Card [number]", 2500, 22.99, 500], ["Loan", 100, null, null]]);
  });

  it("sums cash flow by month", () => {
    expect(exportTable(source(), "cash-flow").rows).toEqual([
      ["2026-02", 5000, 900, 4100],
      ["2026-01", 0, 1000, -1000],
    ]);
  });

  it("sums spending by month and category, with refunds and unlabeled", () => {
    expect(exportTable(source(), "spending").rows).toEqual([
      ["2026-02", "shopping", 700, 1],
      ["2026-02", "unlabeled", 300, 1],
      ["2026-02", "dining", -100, 1],
      ["2026-01", "dining", 1000, 1],
    ]);
  });

  it("orders spending ties by category, keeps a zero sum and a category named constructor", () => {
    const s = empty();
    s.data.accounts = [account("chk"), account("card", { type: "credit" })];
    s.data.transactions = [
      tx("1", "2026-01-01", -100), tx("2", "2026-01-02", -100), tx("3", "2026-01-03", -50),
      tx("4", "2026-01-04", 50, { accountId: "card" }),
    ];
    s.data.labels = { 1: { category: "constructor", setBy: "user" }, 2: { category: "bills_x", setBy: "user" } };
    s.data.labels["3"] = { category: "fees", setBy: "user" };
    s.data.labels["4"] = { category: "fees", setBy: "user" };
    expect(exportTable(s, "spending").rows).toEqual([
      ["2026-01", "bills_x", 100, 1],
      ["2026-01", "constructor", 100, 1],
      ["2026-01", "fees", 0, 2],
    ]);
  });

  it("sorts budgets, goals and rules", () => {
    expect(exportTable(source(), "budgets").rows).toEqual([["dining", 45000], ["shopping", 2000]]);
    expect(exportTable(source(), "goals").rows).toEqual([["constructor", 100, null], ["vacation", 500000, "2027-06-01"]]);
    expect(exportTable(source(), "rules").rows).toEqual([["constructor", "dining"], ["zed", "fees"]]);
  });

  it("changes no input and never gives -0", () => {
    const s = source();
    s.data.transactions.push(tx("n", "2026-02-06", -0));
    s.data.accounts.push(account("n", { balanceCents: -0 }));
    const copy = structuredClone(s);
    const tables = EXPORT_DATA_SETS.map((set) => exportTable(s, set));
    expect(s).toEqual(copy);
    for (const value of tables.flatMap((table) => table.rows.flat())) expect(Object.is(value, -0)).toBe(false);
  });
});

describe("exportFileName", () => {
  it("joins the set and the format", () => {
    expect(exportFileName("cash-flow", "xlsx")).toBe("cash-flow.xlsx");
    expect(exportFileName("transactions", "csv")).toBe("transactions.csv");
  });
});

describe("centsToDecimal", () => {
  it.each([
    [0, "0.00"], [-0, "0.00"], [5, "0.05"], [-5, "-0.05"], [100, "1.00"], [-1200, "-12.00"], [-123456, "-1234.56"],
    [Number.MAX_SAFE_INTEGER, "90071992547409.91"], [-Number.MAX_SAFE_INTEGER, "-90071992547409.91"],
  ])("%s", (cents, text) => {
    expect(centsToDecimal(cents)).toBe(text);
  });

  it.each([1.5, NaN, Infinity, 2 ** 53])("refuses %s", (cents) => {
    expect(() => centsToDecimal(cents)).toThrow(RangeError);
    expect(() => centsToDecimal(cents)).toThrow("cents must be a whole number");
  });
});

describe("toCsv", () => {
  const one = (value: string | number | null, kind: "text" | "money" | "date" | "number" = "text") =>
    toCsv({ columns: [{ name: "H", kind }], rows: [[value]] }).slice("\uFEFFH\r\n".length, -2);

  it("starts with a BOM, ends every line with CRLF and leaves null empty", () => {
    expect(toCsv({ columns: [{ name: "A", kind: "text" }, { name: "Yearly rate %", kind: "number" }], rows: [["x", 22.99], [null, null]] }))
      .toBe("\uFEFFA,Yearly rate %\r\nx,22.99\r\n,\r\n");
    expect(toCsv({ columns: [{ name: "A", kind: "text" }], rows: [] })).toBe("\uFEFFA\r\n");
  });

  it.each([
    ['a"b', '"a""b"'], ["a,b", '"a,b"'], ["a;b", '"a;b"'], ["a\tb", '"a\tb"'], ["a\rb", '"a\rb"'], ["a\nb", '"a\nb"'], ["plain text", "plain text"],
  ])("quotes %j", (value, cell) => {
    expect(one(value)).toBe(cell);
  });

  it.each(["=1+1", "+1", "-1", "@x", " =1", "＝1", "＋1", "－1", "＠x", "\u00a0=1", "\ufeff=1", "\n=1"])("neutralizes %j", (value) => {
    expect(one(value).replace(/^"/, "").startsWith("'")).toBe(true);
  });

  it("prefixes a leading tab or carriage return, then quotes", () => {
    expect(one("\tx")).toBe("\"'\tx\"");
    expect(one("\rx")).toBe("\"'\rx\"");
    expect(one('=HYPERLINK("u","v")')).toBe('"\'=HYPERLINK(""u"",""v"")"');
    expect(one("a=1")).toBe("a=1");
  });

  it("never prefixes money, numbers or dates", () => {
    expect(one(-1200, "money")).toBe("-12.00");
    expect(one(-1.5, "number")).toBe("-1.5");
    expect(one("2026-12-24", "date")).toBe("2026-12-24");
    expect(one(null, "money")).toBe("");
  });

  it("masks long numbers from a description", () => {
    const csv = toCsv(exportTable(source(), "transactions"));
    expect(csv).toContain("PAY [number] NOW");
    expect(csv).not.toContain("123456789012");
  });
});
