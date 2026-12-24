// Spec 015, AC3 and AC4: what each definition computes.
import { describe, expect, it } from "vitest";
import {
  allowedGroupings, formatMetricValue, groupRows, MAX_METRICS, metricContributions, metricPeriod, metricResult,
  metricValue, monthRows, ratioDivisor, type Contribution,
} from "./metrics.ts";
import type { DataSet } from "./reports.ts";
import type { Account, Category, MetricSpec } from "./schemas.ts";

type Row = { date: string; cents: number; category?: Category; merchant?: string | null; account?: string; id?: string };

const account = (id: string, type: Account["type"]): Account => ({
  id, name: id, institution: "Test", type, balanceCents: 0, creditLimitCents: null,
});

function dataSet(rows: Row[]): DataSet {
  const transactions = rows.map((r, i) => ({
    id: r.id ?? `t${i}`, accountId: r.account ?? "chk", date: r.date, amountCents: r.cents, description: "x",
    merchant: r.merchant ?? null, pending: false, pendingTransactionId: null,
  }));
  const labels = Object.fromEntries(rows.flatMap((r, i) =>
    r.category === undefined ? [] : [[r.id ?? `t${i}`, { category: r.category, setBy: "user" as const }]]));
  return { accounts: [account("chk", "checking"), account("card", "credit")], transactions, labels };
}

const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
  name: "M", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true, ...fields,
});

const income = (date: string): Row => ({ date, cents: 300000, category: "income" });
const dining = (date: string, cents: number, merchant: string): Row => ({ date, cents: -cents, category: "dining", merchant });

const AC3 = dataSet([
  { date: "2025-12-15", cents: -1000, category: "groceries" },
  income("2026-01-05"), income("2026-02-05"), income("2026-03-05"), income("2026-04-05"),
  dining("2026-01-10", 30000, "Bistro"), dining("2026-02-10", 20000, "Cafe"),
  dining("2026-03-10", 25000, "Bistro"), dining("2026-04-10", 10000, "Cafe"),
]);

const Q1 = { from: "2026-01", to: "2026-03" };
const none = (value: number | null, percent: number | null = null) => [{ name: null, value, percent }];
const run = (data: DataSet, fields: Partial<MetricSpec>) => metricResult(data, spec(fields));

describe("the example data", () => {
  it("sums, averages and counts dining", () => {
    for (const [operation, value, unit] of [["sum", 75000, "cents"], ["average", 25000, "cents"], ["count", 3, "count"]] as const) {
      expect(run(AC3, { operation, category: "dining" })).toEqual({
        unit, months: Q1, previousMonths: null, rows: none(value), rest: null,
      });
    }
  });

  it("compares with all money in", () => {
    expect(run(AC3, { operation: "ratio", of: "net", ratioTo: "in" })).toMatchObject({ unit: "percent", rows: none(91.7) });
    expect(run(AC3, { operation: "ratio", ratioTo: "in", category: "dining" }).rows).toEqual(none(8.3));
  });

  it("gives the change from the months before", () => {
    expect(run(AC3, { operation: "change", category: "dining", months: 1 })).toEqual({
      unit: "cents", months: { from: "2026-03", to: "2026-03" }, previousMonths: { from: "2026-02", to: "2026-02" },
      rows: none(5000, 25), rest: null,
    });
    expect(run(AC3, { operation: "change", category: "dining", months: 2 })).toEqual({
      unit: "cents", months: null, previousMonths: null, rows: [], rest: null,
    });
  });

  it("lists merchants, and the newest month when partial months count", () => {
    expect(run(AC3, { category: "dining", groupBy: "merchant" }).rows).toEqual([
      { name: "Bistro", value: 55000, percent: null }, { name: "Cafe", value: 20000, percent: null },
    ]);
    expect(run(AC3, { months: 1, fullMonths: false })).toMatchObject({ months: { from: "2026-04", to: "2026-04" }, rows: none(10000) });
  });
});

describe("allowedGroupings", () => {
  it("lists them in order", () => {
    expect(allowedGroupings("sum", "out")).toEqual(["none", "month", "category", "merchant"]);
    expect(allowedGroupings("count", "in")).toEqual(["none", "month", "merchant"]);
    expect(allowedGroupings("ratio", "net")).toEqual(["none", "month"]);
    expect(allowedGroupings("average", "out")).toEqual(["none", "category", "merchant"]);
    expect(allowedGroupings("change", "in")).toEqual(["none", "merchant"]);
    expect(MAX_METRICS).toBe(20);
  });
});

describe("formatMetricValue", () => {
  it("writes money, counts and percents", () => {
    expect(formatMetricValue("cents", -123456)).toBe("-$1,234.56");
    expect(formatMetricValue("cents", 0)).toBe("$0.00");
    expect(formatMetricValue("count", 1234)).toBe("1,234");
    expect(formatMetricValue("percent", 25)).toBe("25.0%");
    expect(formatMetricValue("percent", -8.3)).toBe("-8.3%");
  });
});

describe("months", () => {
  it("drops the earliest and newest month only when fullMonths", () => {
    expect(metricPeriod(AC3, spec({ months: 36 }))).toEqual({ months: ["2026-01", "2026-02", "2026-03"], previous: [] });
    expect(metricPeriod(AC3, spec({ months: 36, fullMonths: false }))!.months).toHaveLength(5);
    expect(metricPeriod(AC3, spec({ operation: "change", months: 2, fullMonths: false }))).toEqual({
      months: ["2026-03", "2026-04"], previous: ["2026-01", "2026-02"],
    });
  });

  it("has months without transactions, and keeps the range despite filters", () => {
    const data = dataSet([dining("2026-01-10", 100, "A"), dining("2026-03-10", 100, "A")]);
    expect(metricPeriod(data, spec({ fullMonths: false, merchant: "Nobody" }))!.months).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("says when there is not enough data", () => {
    const empty = { months: null, previousMonths: null, rows: [], rest: null };
    const two = dataSet([dining("2026-01-10", 100, "A"), dining("2026-02-10", 100, "A")]);
    for (const data of [dataSet([]), two]) {
      for (const fields of [{}, { groupBy: "month" as const }, { operation: "change" as const, months: 1 }]) {
        expect(run(data, fields)).toEqual({ unit: "cents", ...empty });
      }
    }
    expect(metricPeriod(dataSet([]), spec())).toBeNull();
    expect(metricPeriod(two, spec())).toBeNull();
  });
});

describe("matching", () => {
  const data = dataSet([
    { date: "2026-02-01", cents: -5000, category: "dining", merchant: "constructor", id: "constructor" },
    { date: "2026-02-02", cents: 1500, category: "dining", account: "card", merchant: "constructor" },
    { date: "2026-02-03", cents: -9000, category: "transfer" },
    { date: "2026-02-04", cents: 9000, category: "card_payment", account: "card" },
    { date: "2026-02-05", cents: 700 },
    { date: "2026-02-06", cents: 0 },
    { date: "2026-01-06", cents: -1 },
  ]);
  const feb = { fullMonths: false, months: 1 };

  it("counts refunds against out and skips transfers and zeros", () => {
    expect(run(data, feb).rows).toEqual(none(3500));
    expect(run(data, { ...feb, operation: "count" }).rows).toEqual(none(2));
    expect(run(data, { ...feb, operation: "count", of: "net" }).rows).toEqual(none(3));
    expect(run(data, { ...feb, of: "net" }).rows).toEqual(none(-2800));
    expect(metricContributions(data, spec(), ["2026-02"])).toEqual([
      { month: "2026-02", category: "dining", merchant: "constructor", cents: 5000 },
      { month: "2026-02", category: "dining", merchant: "constructor", cents: -1500 },
    ]);
  });

  it("filters by the effective label and the cleaned merchant", () => {
    expect(run(data, { ...feb, category: "dining", merchant: "constructor" }).rows).toEqual(none(3500));
    expect(run(data, { ...feb, merchant: "Nobody" }).rows).toEqual(none(0));
    expect(run(data, { ...feb, operation: "average", merchant: "Nobody" }).rows).toEqual(none(0));
    expect(run(data, { ...feb, groupBy: "merchant" }).rows).toEqual([{ name: "constructor", value: 3500, percent: null }]);
  });
});

describe("values", () => {
  it("rounds averages and ratios, and never gives -0", () => {
    expect(metricValue("average", [100, 100], [], 3, 0)).toEqual({ value: 67, percent: null });
    expect(Object.is(metricValue("average", [-1], [], 3, 0).value, 0)).toBe(true);
    expect(Object.is(metricValue("ratio", [-1], [], 1, 1_000_000).value, 0)).toBe(true);
    expect(Object.is(metricValue("sum", [], [], 1, 0).value, 0)).toBe(true);
    expect(Object.is(metricValue("sum", [5, -5], [], 1, 0).value, 0)).toBe(true);
    expect(Object.is(metricValue("change", [-1], [1_000_000], 1, 0).percent, -100)).toBe(true);
    expect(Object.is(metricValue("change", [999_999], [1_000_000], 1, 0).percent, 0)).toBe(true);
  });

  it("has no ratio or percent with a divisor of 0 or less", () => {
    for (const divisor of [0, -5]) {
      expect(metricValue("ratio", [100], [], 1, divisor)).toEqual({ value: null, percent: null });
    }
    for (const previous of [[], [-100]]) {
      expect(metricValue("change", [300], previous, 1, 0).percent).toBeNull();
    }
    expect(metricValue("change", [300], [], 1, 0).value).toBe(300);
    expect(metricValue("change", [], [200], 1, 0)).toEqual({ value: -200, percent: -100 });
  });

  it("divides by all money of the period, filters ignored", () => {
    expect(ratioDivisor(AC3, "in", ["2026-01", "2026-02"])).toBe(600000);
    expect(ratioDivisor(AC3, "out", ["2026-01", "2026-02"])).toBe(50000);
    expect(ratioDivisor(AC3, "in", ["2025-12"])).toBe(0);
  });

  it("gives each month row its own divisor, zeros included", () => {
    const data = dataSet([
      { date: "2026-01-01", cents: 1000 }, { date: "2026-01-02", cents: -100 },
      { date: "2026-02-02", cents: -100 },
      { date: "2026-03-01", cents: 400 }, { date: "2026-03-02", cents: -100 },
      { date: "2026-04-01", cents: 500 },
    ]);
    const months = ["2026-01", "2026-02", "2026-03", "2026-04"];
    const used = metricContributions(data, spec(), months);
    expect(monthRows(data, spec({ operation: "ratio", ratioTo: "in" }), months, used).map((r) => r.value)).toEqual([10, null, 25, 0]);
    expect(monthRows(data, spec(), months, used).map((r) => [r.name, r.value])).toEqual([
      ["2026-01", 100], ["2026-02", 100], ["2026-03", 100], ["2026-04", 0],
    ]);
    expect(run(data, { groupBy: "month", fullMonths: false, operation: "count" }).rows).toEqual([
      { name: "2026-02", value: 1, percent: null }, { name: "2026-03", value: 1, percent: null }, { name: "2026-04", value: 0, percent: null },
    ]);
  });
});

describe("groups", () => {
  const part = (merchant: string | null, cents: number): Contribution => ({ month: "2026-02", category: null, merchant, cents });
  const names = Array.from({ length: 12 }, (_, i) => `m${String(i).padStart(2, "0")}`);
  // m00 has 1200, m11 has 100.
  const used = names.map((n, i) => part(n, (12 - i) * 100));
  const previous = names.map((n) => part(n, 200));
  const merchants = (fields: Partial<MetricSpec>) => spec({ groupBy: "merchant", ...fields });
  const rows = (fields: Partial<MetricSpec>, monthCount = 1, divisor = 0, before: Contribution[] = []) =>
    groupRows(merchants(fields), used, before, monthCount, divisor);

  it("keeps ten and combines the others, for each operation", () => {
    const sum = rows({});
    expect(sum.rows.map((r) => r.name)).toEqual(names.slice(0, 10));
    expect(sum.rest).toEqual({ groups: 2, value: 300, percent: null });
    expect(rows({ operation: "average" }, 2).rest).toEqual({ groups: 2, value: 150, percent: null });
    const count = rows({ operation: "count" });
    expect(count.rows.map((r) => r.name)).toEqual(names.slice(0, 10));
    expect(count.rest).toEqual({ groups: 2, value: 2, percent: null });
    expect(rows({ operation: "ratio", ratioTo: "in" }, 1, 10000).rest).toEqual({ groups: 2, value: 3, percent: null });
    const change = rows({ operation: "change" }, 1, 0, previous);
    expect(change.rows).toHaveLength(10);
    expect(change.rows[0]).toEqual({ name: "m00", value: 1000, percent: 500 });
    // By absolute value the two smallest changes are those of 0 (m10) and of +/-100.
    const shown = new Set(change.rows.map((r) => r.name));
    const others = names.filter((n) => !shown.has(n));
    const value = others.reduce((sum, n) => sum + (12 - names.indexOf(n)) * 100 - 200, 0);
    expect(change.rest).toEqual({ groups: 2, value, percent: Math.round((value / 400) * 1000) / 10 });
    expect(shown.has("m10")).toBe(false);
  });

  it("breaks ties by name with null last, and keeps odd names apart", () => {
    const tied = [null, "b", "a", "__proto__", "constructor", "B"].map((n) => part(n, 100));
    expect(groupRows(merchants({}), tied, [], 1, 0)).toEqual({
      rows: ["B", "__proto__", "a", "b", "constructor", null].map((name) => ({ name, value: 100, percent: null })),
      rest: null,
    });
  });

  it("sorts by size whatever the sign, and lists groups that add up to 0", () => {
    const result = groupRows(merchants({}), [part("a", 100), part("b", -500), part("c", 50), part("c", -50)], [], 1, 0);
    expect(result.rows.map((r) => [r.name, r.value])).toEqual([["b", -500], ["a", 100], ["c", 0]]);
  });

  it("sorts a null value as 0", () => {
    const result = groupRows(merchants({ operation: "ratio", ratioTo: "in" }), [part("b", 1), part("a", 100)], [], 1, 0);
    expect(result.rows).toEqual([{ name: "a", value: null, percent: null }, { name: "b", value: null, percent: null }]);
  });

  it("includes a group found only in the previous months", () => {
    const data = dataSet([
      { date: "2026-01-05", cents: -700, category: "travel" },
      { date: "2026-02-05", cents: -100, category: "dining" },
      { date: "2026-02-06", cents: -50 },
    ]);
    expect(run(data, { operation: "change", groupBy: "category", months: 1, fullMonths: false }).rows).toEqual([
      { name: "travel", value: -700, percent: -100 },
      { name: "dining", value: 100, percent: null },
      { name: null, value: 50, percent: null },
    ]);
  });
});

it("changes none of its inputs", () => {
  const before = structuredClone(AC3);
  const definition = spec({ operation: "change", groupBy: "merchant", months: 1 });
  const copy = structuredClone(definition);
  const result = metricResult(AC3, definition);
  expect(result.rows).not.toEqual([]);
  expect(AC3).toEqual(before);
  expect(definition).toEqual(copy);
});
