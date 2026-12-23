// AC2: the chart spec's limits and rules, as a file and as the tool's input.
import { describe, expect, it } from "vitest";
import { chartIdInput, listChartsInput, saveChartInput } from "./agent-inputs.ts";
import { chartSpecSchema } from "./schemas.ts";

const SPEC = { title: "Dining", type: "bar", show: ["out"], groupBy: "month", months: 12 };
const ID = "11111111-1111-4111-8111-111111111111";

/** The paths of the issues, or [] when valid. */
const paths = (value: unknown, schema: typeof chartSpecSchema | typeof saveChartInput = chartSpecSchema) => {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe.each([
  ["chartSpecSchema", chartSpecSchema],
  ["saveChartInput", saveChartInput],
] as const)("%s", (_name, schema) => {
  const check = (fields: Record<string, unknown>) => paths({ ...SPEC, ...fields }, schema);

  it("accepts each limit", () => {
    for (const fields of [
      {}, { title: "a" }, { title: "a".repeat(80) }, { months: 1 }, { months: 36 }, { type: "line" },
      { show: ["in", "out", "net"] }, { show: ["net"] }, { category: "dining" }, { category: "Kids" },
      { merchant: "m" }, { merchant: "m".repeat(240) },
      { category: "dining", merchant: "Shop", show: ["in", "net"] },
      { groupBy: "category" }, { groupBy: "merchant" }, { groupBy: "merchant", show: ["in"] },
      { groupBy: "category", category: "dining", merchant: "Shop" },
    ]) {
      expect(check(fields), JSON.stringify(fields)).toEqual([]);
    }
  });

  it.each<[Record<string, unknown>, string]>([
    [{ title: "" }, "title"],
    [{ title: "a".repeat(81) }, "title"],
    [{ title: " padded" }, "title"],
    [{ title: "two  spaces" }, "title"],
    [{ title: "line\nbreak" }, "title"],
    [{ title: "bidi\u202e" }, "title"],
    [{ title: "Card 1234567890123456" }, "title"],
    [{ type: "pie" }, "type"],
    [{ show: [] }, "show"],
    [{ show: ["in", "in"] }, "show"],
    [{ show: ["in", "out", "net", "in"] }, "show"],
    [{ show: ["total"] }, "show.0"],
    [{ groupBy: "account" }, "groupBy"],
    [{ months: 0 }, "months"],
    [{ months: 37 }, "months"],
    [{ months: 1.5 }, "months"],
    [{ category: "transfer" }, "category"],
    [{ category: "card_payment" }, "category"],
    [{ category: "loan_payment" }, "category"],
    [{ category: " spaced " }, "category"],
    [{ merchant: "" }, "merchant"],
    [{ merchant: "m".repeat(241) }, "merchant"],
    [{ merchant: "__proto__" }, "merchant"],
  ])("rejects %j", (fields, path) => {
    expect(check(fields)).toContain(path);
  });

  it.each<[Record<string, unknown>, string]>([
    [{ type: "line", groupBy: "category" }, "type"],
    [{ type: "line", groupBy: "merchant" }, "type"],
    [{ groupBy: "category", show: ["in"] }, "show"],
    [{ groupBy: "category", show: ["net"] }, "show"],
    [{ groupBy: "category", show: ["out", "in"] }, "show"],
    [{ groupBy: "merchant", show: ["net"] }, "show"],
    [{ groupBy: "merchant", show: ["in", "out"] }, "show"],
  ])("rejects the combination %j at its path", (fields, path) => {
    expect(check(fields)).toEqual([path]);
  });

  it("rejects unknown keys and missing fields", () => {
    expect(schema.safeParse({ ...SPEC, color: "red" }).success).toBe(false);
    for (const key of ["title", "type", "show", "groupBy"]) {
      const { [key as keyof typeof SPEC]: _gone, ...rest } = SPEC;
      expect(paths(rest, schema), key).toContain(key);
    }
  });
});

describe("the tool inputs", () => {
  const { months: _months, ...noMonths } = SPEC;

  it("defaults months to 12 in the input only", () => {
    expect(saveChartInput.parse(noMonths)).toEqual(SPEC);
    expect(paths(noMonths)).toEqual(["months"]);
  });

  it("takes an optional chartId that must be a UUID", () => {
    expect(saveChartInput.parse({ ...SPEC, chartId: ID }).chartId).toBe(ID);
    expect(paths({ ...SPEC, chartId: "../rules" }, saveChartInput)).toEqual(["chartId"]);
    expect(chartSpecSchema.safeParse({ ...SPEC, chartId: ID }).success).toBe(false);
  });

  it("checks chartIdInput and listChartsInput", () => {
    expect(chartIdInput.parse({ chartId: ID })).toEqual({ chartId: ID });
    for (const bad of [{}, { chartId: "x" }, { chartId: ID, more: 1 }]) expect(chartIdInput.safeParse(bad).success).toBe(false);
    expect(listChartsInput.parse({})).toEqual({});
    expect(listChartsInput.safeParse({ a: 1 }).success).toBe(false);
  });
});
