// 025 AC5: the chart form's values and checks.
import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
import type { ChartSpec } from "@finapp/shared/schemas";
import { describe, expect, it } from "vitest";
import {
  BAD_MERCHANT, BAD_MONTHS, BAD_TITLE, chartProblems, draftOf, DUPLICATE_CHART, merchantOptions, NEW_CHART,
  readDraft, withGroupBy, type ChartDraft,
} from "./chart-form.ts";

const draft = (over: Partial<ChartDraft> = {}): ChartDraft => ({ ...NEW_CHART, title: "Mine", ...over });
const saved = (spec: ChartSpec): OverviewChart => ({ id: "c1", spec, data: { months: null, points: [], rest: null } });

describe("draft-of", () => {
  it("turns a spec into text, keeping the order of show", () => {
    expect(draftOf({ title: "T", type: "line", show: ["net", "in"], groupBy: "month", months: 3 })).toEqual({
      title: "T", type: "line", show: ["net", "in"], groupBy: "month", category: "", merchant: "", months: "3",
    });
    expect(draftOf({ title: "T", type: "bar", show: ["out"], groupBy: "category", months: 12, category: "Kids", merchant: "Cafe" }))
      .toMatchObject({ category: "Kids", merchant: "Cafe" });
  });
});

describe("with-group-by", () => {
  it("drops what the new grouping does not allow (AC5)", () => {
    const start = draft({ type: "line", show: ["in", "net"], category: "dining", merchant: "Cafe", months: "x" });
    const copy = structuredClone(start);
    expect(withGroupBy(start, "category")).toEqual({ ...start, groupBy: "category", type: "bar", show: ["out"] });
    expect(start).toEqual(copy);
  });

  it("keeps what is still allowed", () => {
    expect(withGroupBy(draft({ show: ["in"] }), "merchant").show).toEqual(["in"]);
    expect(withGroupBy(draft({ show: ["in"] }), "category").show).toEqual(["out"]);
    const month = withGroupBy(draft({ groupBy: "merchant", show: ["in"] }), "month");
    expect([month.groupBy, month.type, month.show]).toEqual(["month", "bar", ["in"]]);
    expect(withGroupBy(draft({ type: "line", show: ["net", "in"] }), "month")).toMatchObject({ type: "line", show: ["net", "in"] });
  });
});

describe("read-draft", () => {
  it("trims and converts, leaving empty filters out", () => {
    const result = readDraft(draft({ title: "  Mine  ", months: " 12 " }));
    expect(result).toEqual({ spec: { title: "Mine", type: "bar", show: ["out"], groupBy: "month", months: 12 }, titleBad: false, monthsBad: false });
    expect(Object.keys(result.spec!)).not.toContain("category");
    expect(Object.keys(result.spec!)).not.toContain("merchant");
    expect(readDraft(draft({ category: "Kids", merchant: "Cafe" })).spec).toMatchObject({ category: "Kids", merchant: "Cafe" });
    expect(readDraft(draft({ months: "36" })).spec!.months).toBe(36);
    expect(readDraft(draft({ months: "1" })).spec!.months).toBe(1);
  });

  it.each(["", "  ", "0", "37", "1.5", "-1", "+3", "1e1", "0x2", "twelve", "99999999999999999999"])(
    "refuses months %j (AC5)",
    (months) => {
      expect(readDraft(draft({ months }))).toEqual({ spec: null, titleBad: false, monthsBad: true });
    },
  );

  it.each(["", "   ", "x".repeat(81), "Card 4111 1111 1111 1111", "a\u202Eb", "a\nb", "two  spaces"])(
    "refuses the title %j but still gives a spec",
    (title) => {
      const result = readDraft(draft({ title }));
      expect(result.titleBad).toBe(true);
      expect(result.spec!.title).toBe(title.trim());
    },
  );

  it("accepts a title of 80 characters and one that looks like HTML", () => {
    expect(readDraft(draft({ title: "x".repeat(80) })).titleBad).toBe(false);
    expect(readDraft(draft({ title: "<img src=x>" })).titleBad).toBe(false);
  });
});

describe("merchant-options", () => {
  const tx = (merchant: string | null) => ({ merchant }) as OverviewTransaction;

  it("lists distinct cleaned names in plain order", () => {
    const list = [tx("zed"), tx("Cafe"), tx("  Cafe "), tx(null), tx("   "), tx("__proto__"), tx("constructor"), tx("Shop 123456789")];
    expect(merchantOptions(list)).toEqual(["Cafe", "Shop [number]", "constructor", "zed"]);
    expect(merchantOptions([])).toEqual([]);
  });
});

describe("chart-problems", () => {
  const spec: ChartSpec = { title: "Mine", type: "bar", show: ["out"], groupBy: "month", months: 12 };

  it("finds nothing wrong with a good draft", () => {
    expect(chartProblems(draft({ merchant: "Cafe" }), [], ["Cafe"], true)).toEqual({});
  });

  it("names each problem", () => {
    expect(chartProblems(draft({ title: "", months: "0", merchant: "Gone" }), [], ["Cafe"], true)).toEqual({
      title: BAD_TITLE, months: BAD_MONTHS, merchant: BAD_MERCHANT,
    });
  });

  it("refuses an exact copy only when adding", () => {
    expect(chartProblems(draft({ title: " Mine " }), [saved(spec)], [], true)).toEqual({ duplicate: DUPLICATE_CHART });
    expect(chartProblems(draft(), [saved(spec)], [], false)).toEqual({});
    expect(chartProblems(draft({ months: "6" }), [saved(spec)], [], true)).toEqual({});
  });
});
