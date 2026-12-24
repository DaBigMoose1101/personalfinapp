// Where costs could be cut.
import { describe, expect, it } from "vitest";
import { CHECKING, EDGES, EXAMPLE } from "./cost-cuts-fixtures.ts";
import {
  categoryCuts, costCuts, feeCuts, fullMonths, monthlyAmount, sortCuts, subscriptionCuts, unlabeledAverage, type CostCut,
} from "./cost-cuts.ts";
import type { DetectedItem } from "./forecast.ts";
import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";

const MONTHS = ["2026-01", "2026-02", "2026-03"];
const ASSUMPTIONS = [
  "Assumes you cancel each subscription listed. The app can't tell which ones you use.",
  "Compares dining, shopping and entertainment with your own lowest recent month, not with other people's spending.",
  "Assumes fees can be avoided completely.",
  "Doesn't look at groceries, bills, travel, interest or categories you created.",
  "Finds only subscriptions that repeat at least monthly, not yearly ones.",
];

const sums = (...values: number[]) => values.map((v) => new Map([["dining", v]]));
const cut = (fields: Partial<CostCut>): CostCut => ({
  kind: "category", category: "dining", name: null, currentCents: 1000, targetCents: 0, savingCents: 1000, lowestMonth: null, ...fields,
});
const spend = (date: string, cents: number, category?: string, merchant = "Place"): Spec =>
  ({ date, cents: -cents, merchant, ...(category === undefined ? {} : { category }) });
const build = (specs: Spec[]) => dataSet([...EDGES, ...specs], CHECKING);

describe("monthlyAmount", () => {
  it("turns each cadence into a month's amount", () => {
    expect(monthlyAmount(1000, "month")).toBe(1000);
    expect(monthlyAmount(1000, "half-month")).toBe(2000);
    expect(monthlyAmount(1000, "two-weeks")).toBe(2167);
    expect(monthlyAmount(1000, "week")).toBe(4333);
  });
});

describe("fullMonths", () => {
  const months = (dates: string[], asOf: string) => {
    const data = dataSet(dates.map((date) => ({ date, cents: -100 })));
    const copy = structuredClone(data.transactions);
    const result = fullMonths(data.transactions, asOf);
    expect(data.transactions).toEqual(copy);
    return result;
  };

  it("has none without transactions or with only one full month", () => {
    expect(months([], "2026-03-10")).toEqual([]);
    expect(months(["2026-01-15", "2026-02-10", "2026-03-10"], "2026-03-10")).toEqual([]);
    expect(months(["2026-03-01", "2026-03-10"], "2026-03-10")).toEqual([]);
  });

  it("takes two, never the first month or asOf's", () => {
    expect(months(["2026-04-10", "2026-01-31"], "2026-04-10")).toEqual(["2026-02", "2026-03"]);
  });

  it("keeps the newest three, months without transactions included", () => {
    expect(months(["2026-08-01", "2025-11-05", "2026-02-02"], "2026-08-01")).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(months(["2026-01-05", "2026-02-02", "2026-05-01"], "2026-05-01")).toEqual(["2026-02", "2026-03", "2026-04"]);
  });

  it("crosses a year end", () => {
    expect(months(["2025-10-31", "2026-02-01"], "2026-02-01")).toEqual(["2025-11", "2025-12", "2026-01"]);
  });
});

describe("subscriptionCuts", () => {
  const item = (fields: Partial<DetectedItem>): DetectedItem => ({
    name: "Streamhaven", direction: "out", category: "subscriptions", every: "week", amountCents: 1000, varies: false,
    lastDate: "2026-03-03", nextDate: "2026-04-10", days: [], ids: ["t1"], ...fields,
  });

  it("makes a cut of each subscription paid out, and of nothing else", () => {
    const items = [
      item({}),
      item({ name: "Rent", category: "housing" }),
      item({ name: "Payout", direction: "in" }),
      item({ name: "Unlabeled", category: null }),
      item({ name: "Tunevale", every: "month", amountCents: 1099 }),
    ];
    const copy = structuredClone(items);
    expect(subscriptionCuts(items)).toEqual([
      { kind: "subscription", category: "subscriptions", name: "Streamhaven", currentCents: 4333, targetCents: 0, savingCents: 4333, lowestMonth: null },
      { kind: "subscription", category: "subscriptions", name: "Tunevale", currentCents: 1099, targetCents: 0, savingCents: 1099, lowestMonth: null },
    ]);
    expect(items).toEqual(copy);
  });
});

describe("categoryCuts", () => {
  it("compares the average with the lowest month", () => {
    expect(categoryCuts(MONTHS, sums(30000, 20000, 25000))).toEqual([
      { kind: "category", category: "dining", name: null, currentCents: 25000, targetCents: 20000, savingCents: 5000, lowestMonth: "2026-02" },
    ]);
  });

  it("skips a saving of 499 and keeps one of 500", () => {
    expect(categoryCuts(MONTHS, sums(1000, 1749, 1748))).toEqual([]);
    expect(categoryCuts(MONTHS, sums(1000, 1750, 1750))).toMatchObject([{ currentCents: 1500, targetCents: 1000, savingCents: 500 }]);
  });

  it("skips a category whose lowest month is zero, missing or negative", () => {
    expect(categoryCuts(MONTHS, sums(30000, 0, 30000))).toEqual([]);
    expect(categoryCuts(MONTHS, [new Map([["dining", 30000]]), new Map(), new Map([["dining", 30000]])])).toEqual([]);
    expect(categoryCuts(MONTHS, sums(30000, -100, 30000))).toEqual([]);
  });

  it("takes the newest month on a tie", () => {
    expect(categoryCuts(MONTHS, sums(1000, 1000, 9000))).toMatchObject([{ lowestMonth: "2026-02" }]);
    expect(categoryCuts(MONTHS, sums(9000, 1000, 1000))).toMatchObject([{ lowestMonth: "2026-03" }]);
  });

  it("lists only dining, shopping and entertainment", () => {
    const maps = [9000, 1000, 9000].map((v) => new Map(
      ["groceries", "interest", "Hobbies", "housing", "travel", "transport", "other", "fees", "subscriptions", "shopping", "entertainment"].map((c) => [c, v]),
    ));
    expect(categoryCuts(MONTHS, maps).map((c) => c.category).sort()).toEqual(["entertainment", "shopping"]);
  });

  it("has none without months", () => {
    expect(categoryCuts([], [])).toEqual([]);
  });
});

describe("feeCuts", () => {
  const fees = (...values: number[]) => values.map((v) => new Map([["fees", v]]));

  it("averages the fees over the months, with no minimum", () => {
    expect(feeCuts([new Map(), new Map([["fees", 3500]]), new Map()])).toEqual([
      { kind: "fees", category: "fees", name: null, currentCents: 1167, targetCents: 0, savingCents: 1167, lowestMonth: null },
    ]);
    expect(feeCuts(fees(2, 2))).toMatchObject([{ savingCents: 2 }]);
  });

  it("has none when the average is zero or less, or without months", () => {
    expect(feeCuts(fees(0, 0))).toEqual([]);
    expect(feeCuts(fees(-500, 100))).toEqual([]);
    expect(feeCuts([])).toEqual([]);
  });
});

describe("unlabeledAverage", () => {
  it("averages unlabeled spending inside the months only", () => {
    const data = dataSet([
      spend("2025-12-31", 90000),
      spend("2026-01-02", 1000),
      spend("2026-02-02", 1001),
      spend("2026-02-03", 5000, "dining"),
      { date: "2026-03-02", cents: 70000 },
      { date: "2026-03-03", cents: 300, accountId: "card" },
      spend("2026-04-01", 90000),
    ]);
    const copy = structuredClone(data);
    expect(unlabeledAverage(data, MONTHS)).toBe(567);
    expect(data).toEqual(copy);
  });

  it("counts an id such as constructor as unlabeled", () => {
    const data = dataSet([spend("2026-01-02", 3000)]);
    data.transactions[0]!.id = "constructor";
    expect(unlabeledAverage(data, MONTHS)).toBe(1000);
  });

  it("is never negative, and 0 without months", () => {
    const refunds = dataSet([{ date: "2026-01-02", cents: 900, accountId: "card" }]);
    expect(Object.is(unlabeledAverage(refunds, MONTHS), 0)).toBe(true);
    const cent = dataSet([{ date: "2026-01-02", cents: 1, accountId: "card" }]);
    expect(Object.is(unlabeledAverage(cent, MONTHS), 0)).toBe(true);
    expect(unlabeledAverage(dataSet([spend("2026-01-02", 3000)]), [])).toBe(0);
  });
});

describe("sortCuts", () => {
  it("sorts by saving, then kind, category and name, without changing its input", () => {
    const cuts = [
      cut({ kind: "subscription", category: "subscriptions", name: "b" }),
      cut({ kind: "fees", category: "fees" }),
      cut({ category: "shopping" }),
      cut({ kind: "subscription", category: "subscriptions", name: "a" }),
      cut({ category: "dining" }),
      cut({ kind: "subscription", category: "subscriptions", name: "Z" }),
      cut({ category: "entertainment", savingCents: 2000 }),
    ];
    const copy = structuredClone(cuts);
    expect(sortCuts(cuts).map((c) => c.name ?? c.category)).toEqual(["entertainment", "dining", "shopping", "fees", "Z", "a", "b"]);
    expect(cuts).toEqual(copy);
  });
});

describe("costCuts", () => {
  it("works out the example", () => {
    const data = EXAMPLE();
    const copy = structuredClone(data);
    expect(costCuts(data)).toEqual({
      asOf: "2026-04-10",
      months: MONTHS,
      cuts: [
        { kind: "category", category: "dining", name: null, currentCents: 25000, targetCents: 20000, savingCents: 5000, lowestMonth: "2026-02" },
        { kind: "subscription", category: "subscriptions", name: "Streamhaven", currentCents: 1500, targetCents: 0, savingCents: 1500, lowestMonth: null },
        { kind: "fees", category: "fees", name: null, currentCents: 1167, targetCents: 0, savingCents: 1167, lowestMonth: null },
      ],
      totalCents: 7667,
      unlabeledCents: 2000,
      assumptions: ASSUMPTIONS,
    });
    expect(data).toEqual(copy);
  });

  it("is empty without transactions", () => {
    expect(costCuts(dataSet([]))).toEqual({ asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] });
  });

  it("still lists subscriptions with one full month, and nothing else", () => {
    const result = costCuts(dataSet([
      ...series(["2026-01-03", "2026-02-03", "2026-03-03"], -1500, { merchant: "Streamhaven", category: "subscriptions" }),
      spend("2026-02-10", 9000, "fees"),
      spend("2026-02-11", 9000),
    ], CHECKING));
    expect(result.months).toEqual([]);
    expect(result.cuts.map((c) => c.name)).toEqual(["Streamhaven"]);
    expect(result).toMatchObject({ asOf: "2026-03-03", totalCents: 1500, unlabeledCents: 0, assumptions: ASSUMPTIONS });
  });

  it("leaves out an ended subscription", () => {
    const result = costCuts(build(series(["2025-09-03", "2025-10-03", "2025-11-03"], -1500, { merchant: "Old", category: "subscriptions" })));
    expect(result.cuts).toEqual([]);
    expect(result.totalCents).toBe(0);
  });

  it("does not count a subscription's older transactions again in another category", () => {
    const result = costCuts(build([
      ...series(["2026-01-03", "2026-02-03", "2026-03-03"], -2000, { merchant: "Stream", category: "entertainment" }),
      { date: "2026-04-03", cents: -2000, merchant: "Stream", category: "subscriptions" },
      spend("2026-01-12", 3000, "entertainment", "Cinema"),
      spend("2026-02-17", 1000, "entertainment", "Cinema"),
      spend("2026-03-22", 3000, "entertainment", "Cinema"),
    ]));
    expect(result.cuts.find((c) => c.category === "entertainment")).toMatchObject({ currentCents: 2333, targetCents: 1000 });
    expect(result.cuts.map((c) => c.kind)).toEqual(["subscription", "category"]);
  });

  it("takes card refunds off a category", () => {
    const data = dataSet([
      ...EDGES,
      spend("2026-01-12", 5000, "shopping"),
      spend("2026-02-12", 5000, "shopping"),
      spend("2026-03-12", 5000, "shopping"),
      { date: "2026-02-20", cents: 3000, accountId: "card", category: "shopping" },
    ], [...CHECKING, account("card", "credit")]);
    expect(costCuts(data).cuts).toMatchObject([{ category: "shopping", currentCents: 4000, targetCents: 2000, savingCents: 2000, lowestMonth: "2026-02" }]);
  });

  it("never lists groceries, interest or the user's own category", () => {
    const specs = ["groceries", "interest", "Hobbies"].flatMap((category) => [
      spend("2026-01-12", 9000, category, category),
      spend("2026-02-17", 100, category, category),
      spend("2026-03-22", 50000, category, category),
    ]);
    expect(costCuts(build(specs))).toMatchObject({ cuts: [], totalCents: 0, months: MONTHS });
  });
});
