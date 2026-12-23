// AC3 and AC4: the numbers behind a chart.
import { describe, expect, it } from "vitest";
import { generateSampleData } from "../../server/src/sample.ts";
import { monthlyCashFlow } from "./cash-flow.ts";
import { chartData, chartTransactions, groupPoints, MAX_CHART_GROUPS, monthPoints, shownCents } from "./charts.ts";
import type { DataSet } from "./reports.ts";
import type { Account, ChartSpec, Label, Transaction } from "./schemas.ts";

const account = (id: string, type: Account["type"]): Account => ({
  id, name: id, institution: "Bank", type, balanceCents: 0, creditLimitCents: null,
});
const tx = (id: string, date: string, amountCents: number, merchant: string | null = "Shop", accountId = "chk"): Transaction => ({
  id, accountId, date, amountCents, description: id, merchant, pending: false, pendingTransactionId: null,
});
const label = (category: string): Label => ({ category, setBy: "user" });
const spec = (fields: Partial<ChartSpec> = {}): ChartSpec => ({
  title: "Chart", type: "bar", show: ["out"], groupBy: "month", months: 12, ...fields,
});
const data = (transactions: Transaction[], labels: Record<string, Label> = {}): DataSet => ({
  accounts: [account("chk", "checking"), account("card", "credit")], transactions, labels,
});

const BASIC = data(
  [
    tx("pay", "2026-01-05", 5000, "Employer"),
    tx("food", "2026-01-10", -700, "Cafe"),
    tx("move", "2026-01-11", -900, null),
    tx("shop", "2026-03-02", -300, "Shop 123456789", "card"),
    tx("back", "2026-03-03", 1000, "Shop 123456789", "card"),
    tx("constructor", "2026-03-04", -50, null),
  ],
  { food: label("dining"), move: label("transfer"), pay: label("income") },
);

describe("shownCents", () => {
  it("follows the order of show and never gives -0", () => {
    expect(shownCents(["net", "in", "out"], 10, 3)).toEqual([7, 10, 3]);
    expect(shownCents(["out"], 0, 5)).toEqual([5]);
    const zeros = shownCents(["in", "out", "net"], -0, -0);
    expect(zeros.every((value) => Object.is(value, 0))).toBe(true);
  });
});

describe("chartTransactions", () => {
  const ids = (s: ChartSpec, from = "2026-01", to = "2026-03") => chartTransactions(BASIC, s, from, to).map((t) => t.id);

  it("limits by month, both ends included", () => {
    expect(ids(spec())).toHaveLength(6);
    expect(ids(spec(), "2026-02", "2026-03")).toEqual(["shop", "back", "constructor"]);
    expect(ids(spec(), "2026-01", "2026-01")).toEqual(["pay", "food", "move"]);
  });

  it("filters by category and by cleaned merchant", () => {
    expect(ids(spec({ category: "dining" }))).toEqual(["food"]);
    expect(ids(spec({ merchant: "Shop [number]" }))).toEqual(["shop", "back"]);
    expect(ids(spec({ merchant: "Shop 123456789" }))).toEqual([]);
    expect(ids(spec({ merchant: "cafe" }))).toEqual([]);
    expect(ids(spec({ merchant: "Cafe", category: "fees" }))).toEqual([]);
  });

  it("matches no category for an id such as constructor without a label", () => {
    expect(ids(spec({ category: "other" }))).toEqual([]);
  });
});

describe("monthPoints", () => {
  it("gives one point per month in the order given, with zeros", () => {
    const s = spec({ show: ["in", "out", "net"] });
    expect(monthPoints(BASIC, s, ["2026-01", "2026-02", "2026-03"], BASIC.transactions)).toEqual([
      { name: "2026-01", cents: [5000, 700, 4300] },
      { name: "2026-02", cents: [0, 0, 0] },
      { name: "2026-03", cents: [0, -650, 650] },
    ]);
  });
});

describe("groupPoints", () => {
  it("groups by category with null for unlabeled, skipping zero contributions", () => {
    const s = spec({ groupBy: "category" });
    expect(groupPoints(BASIC, s, BASIC.transactions)).toEqual({
      points: [{ name: "dining", cents: [700] }, { name: null, cents: [-650] }],
      rest: null,
    });
  });

  it("groups money in by merchant", () => {
    const s = spec({ groupBy: "merchant", show: ["in"] });
    expect(groupPoints(BASIC, s, BASIC.transactions).points).toEqual([{ name: "Employer", cents: [5000] }]);
  });

  it("keeps a group that adds up to zero, and names such as constructor and __proto__", () => {
    const d = data([
      tx("a", "2026-01-01", -100, "constructor"),
      tx("b", "2026-01-01", -200, "__proto__"),
      tx("c", "2026-01-01", -300, "Even", "card"),
      tx("d", "2026-01-02", 300, "Even", "card"),
      tx("e", "2026-01-02", -100, "constructor"),
    ]);
    expect(groupPoints(d, spec({ groupBy: "merchant" }), d.transactions).points).toEqual([
      { name: "__proto__", cents: [200] },
      { name: "constructor", cents: [200] },
      { name: "Even", cents: [0] },
    ]);
  });

  it("sorts ties by plain name with null last", () => {
    const d = data([
      tx("1", "2026-01-01", -100, null),
      tx("2", "2026-01-01", -100, "b"),
      tx("3", "2026-01-01", -100, "a"),
      tx("4", "2026-01-01", -100, "B"),
    ]);
    expect(groupPoints(d, spec({ groupBy: "merchant" }), d.transactions).points.map((p) => p.name)).toEqual(["B", "a", "b", null]);
  });

  it("keeps the first ten and sums the rest", () => {
    const d = data(Array.from({ length: 13 }, (_, i) => tx(`t${i}`, "2026-01-01", -(i + 1) * 10, `M${i}`)));
    const result = groupPoints(d, spec({ groupBy: "merchant" }), d.transactions);
    expect(result.points).toHaveLength(MAX_CHART_GROUPS);
    expect(result.points[0]).toEqual({ name: "M12", cents: [130] });
    expect(result.rest).toEqual({ groups: 3, cents: 60 });
    const ten = groupPoints(d, spec({ groupBy: "merchant" }), d.transactions.slice(0, 10));
    expect(ten.rest).toBeNull();
  });
});

describe("chartData", () => {
  it("covers the newest months, oldest first, including empty ones", () => {
    expect(chartData(BASIC, spec({ months: 2 }))).toEqual({
      months: { from: "2026-02", to: "2026-03" },
      points: [{ name: "2026-02", cents: [0] }, { name: "2026-03", cents: [-650] }],
      rest: null,
    });
    expect(chartData(BASIC, spec({ months: 36 })).months).toEqual({ from: "2026-01", to: "2026-03" });
  });

  it("takes the months from all the data, before the filters", () => {
    expect(chartData(BASIC, spec({ months: 2, category: "dining" }))).toEqual({
      months: { from: "2026-02", to: "2026-03" },
      points: [{ name: "2026-02", cents: [0] }, { name: "2026-03", cents: [0] }],
      rest: null,
    });
    expect(chartData(BASIC, spec({ months: 1, groupBy: "category", category: "dining" })).points).toEqual([]);
  });

  it("groups by category within the months", () => {
    expect(chartData(BASIC, spec({ months: 1, groupBy: "category" }))).toEqual({
      months: { from: "2026-03", to: "2026-03" },
      points: [{ name: null, cents: [-650] }],
      rest: null,
    });
  });

  it("gives nothing without transactions", () => {
    for (const groupBy of ["month", "category", "merchant"] as const) {
      expect(chartData(data([]), spec({ groupBy }))).toEqual({ months: null, points: [], rest: null });
    }
  });

  it("changes none of its inputs", () => {
    const d = structuredClone(BASIC);
    const s = spec({ show: ["net", "in"], category: "dining", merchant: "Cafe" });
    const copy = structuredClone(s);
    chartData(d, s);
    chartData(d, spec({ groupBy: "merchant" }));
    expect(d).toEqual(BASIC);
    expect(s).toEqual(copy);
  });

  it("agrees with cash flow on the sample data", () => {
    const sample = generateSampleData("2026-12-22");
    const flow = monthlyCashFlow(sample.accounts, sample.transactions, sample.labels);
    const chart = chartData(sample, spec({ show: ["in", "out", "net"], months: 36 }));
    expect(chart.points).toEqual(
      [...flow].reverse().map((m) => ({ name: m.month, cents: [m.inCents, m.outCents, m.netCents] })),
    );
    const groups = chartData(sample, spec({ groupBy: "category", months: 1 }));
    const total = groups.points.reduce((sum, p) => sum + p.cents[0]!, groups.rest?.cents ?? 0);
    expect(total).toBe(flow[0]!.outCents);
  });
});
