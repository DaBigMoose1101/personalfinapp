// 025: the choices a chart offers, and the data the browser preview is computed from.
import { describe, expect, it } from "vitest";
import { allowedChartTypes, allowedShows, chartDataSet, sameChartSpec, showKey } from "./charts.ts";
import type { OverviewTransaction } from "./overview.ts";
import { chartSpecSchema, type Account, type ChartSpec } from "./schemas.ts";

const GROUPS = ["month", "category", "merchant"] as const;
const ALL_SHOWS: ChartSpec["show"][] = [["in"], ["out"], ["net"], ["in", "out"], ["in", "net"], ["out", "net"], ["in", "out", "net"]];

describe("allowed-shows", () => {
  it("lists every combination by month, in order", () => {
    expect(allowedShows("month")).toEqual(ALL_SHOWS);
    expect(allowedShows("category")).toEqual([["out"]]);
    expect(allowedShows("merchant")).toEqual([["in"], ["out"]]);
  });

  it("gives new arrays each time", () => {
    allowedShows("month")[0]!.push("net");
    expect(allowedShows("month")[0]).toEqual(["in"]);
  });
});

describe("allowed-chart-types", () => {
  it("offers lines only by month", () => {
    expect(allowedChartTypes("month")).toEqual(["bar", "line"]);
    expect(allowedChartTypes("category")).toEqual(["bar"]);
    expect(allowedChartTypes("merchant")).toEqual(["bar"]);
  });

  it("agrees with the schema for every type, grouping and show (AC2)", () => {
    let accepted = 0;
    for (const type of ["bar", "line"] as const) {
      for (const groupBy of GROUPS) {
        for (const show of ALL_SHOWS) {
          const offered = allowedChartTypes(groupBy).includes(type)
            && allowedShows(groupBy).some((s) => showKey(s) === showKey(show));
          const ok = chartSpecSchema.safeParse({ title: "T", type, show, groupBy, months: 12 }).success;
          expect([type, groupBy, show, offered]).toEqual([type, groupBy, show, ok]);
          if (ok) accepted++;
        }
      }
    }
    expect(accepted).toBe(17);
  });
});

describe("show-key", () => {
  it("orders the values in, out, net without changing its input", () => {
    const show: ChartSpec["show"] = ["net", "in"];
    expect(showKey(show)).toBe("in,net");
    expect(show).toEqual(["net", "in"]);
    expect(showKey(["net", "out", "in"])).toBe("in,out,net");
    expect(showKey(["out"])).toBe("out");
  });
});

describe("sameChartSpec in shared", () => {
  it("compares every field and the order of show", () => {
    const spec: ChartSpec = { title: "T", type: "bar", show: ["in", "out"], groupBy: "month", months: 12 };
    expect(sameChartSpec(spec, { ...spec, category: undefined })).toBe(true);
    expect(sameChartSpec(spec, { ...spec, show: ["out", "in"] })).toBe(false);
    expect(sameChartSpec(spec, { ...spec, merchant: "Shop" })).toBe(false);
  });
});

describe("chart-data-set", () => {
  const accounts: Account[] = [
    { id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 1, creditLimitCents: null },
  ];
  const tx = (id: string, category: string | null): OverviewTransaction => ({
    id, accountId: "a1", date: "2026-01-02", amountCents: -5, description: "X", merchant: null,
    pending: false, pendingTransactionId: null, category, receipt: null,
  });

  it("labels the categorized transactions only, safely for any id", () => {
    const transactions = [tx("t1", "dining"), tx("t2", null), tx("__proto__", "fees"), tx("constructor", null)];
    const copy = structuredClone(transactions);
    const data = chartDataSet(accounts, transactions);
    expect(data.accounts).toBe(accounts);
    expect(data.transactions).toBe(transactions);
    expect(transactions).toEqual(copy);
    expect(Object.keys(data.labels).sort()).toEqual(["__proto__", "t1"]);
    expect(Object.getPrototypeOf(data.labels)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(data.labels, "__proto__")!.value).toEqual({ category: "fees", setBy: "user" });
    expect(data.labels.t1).toEqual({ category: "dining", setBy: "user" });
  });
});
