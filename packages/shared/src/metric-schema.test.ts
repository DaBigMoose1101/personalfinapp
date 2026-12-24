// Spec 015, AC2: the definition, the tool inputs and the proposal kind.
import { describe, expect, it } from "vitest";
import { addMetricInput, metricIdInput, metricsInput, proposeMetricInput } from "./agent-inputs.ts";
import { metricSpecSchema, proposalSchema, type MetricSpec } from "./schemas.ts";

const base: MetricSpec = { name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true };
const ratio = { ...base, operation: "ratio" as const, ratioTo: "in" as const };

const paths = (value: unknown, schema: typeof metricSpecSchema | typeof proposeMetricInput = metricSpecSchema) => {
  const result = schema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe("metricSpecSchema", () => {
  it("accepts every limit and refuses what is past it", () => {
    for (const fields of [
      { name: "a" }, { name: "a".repeat(60) }, { months: 1 }, { months: 36 }, { fullMonths: false },
      { category: "dining" }, { category: "Kids" }, { merchant: "m".repeat(240) },
    ]) {
      expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual([]);
    }
    for (const [key, value] of [
      ["name", ""], ["name", "a".repeat(61)], ["name", "acct 1234567890123456"], ["name", " padded "],
      ["operation", "max"], ["of", "both"], ["groupBy", "day"], ["ratioTo", "net"], ["months", 0], ["months", 37],
      ["months", 1.5], ["months", "3"], ["fullMonths", "yes"], ["category", "transfer"], ["category", "card_payment"],
      ["category", "loan_payment"], ["merchant", ""], ["merchant", "m".repeat(241)], ["merchant", "__proto__"],
    ] as [string, unknown][]) {
      expect(paths({ ...base, [key]: value }), `${key} ${String(value)}`).toEqual([key]);
    }
  });

  it("requires every field and refuses unknown keys", () => {
    expect(paths(base)).toEqual([]);
    for (const key of Object.keys(base)) {
      expect(paths({ ...base, [key]: undefined }), key).toEqual([key]);
    }
    for (const extra of ["formula", "expression", "accountId"]) {
      expect(metricSpecSchema.safeParse({ ...base, [extra]: "1+1" }).success, extra).toBe(false);
    }
  });

  it("needs ratioTo for a ratio and refuses it elsewhere", () => {
    expect(paths(ratio)).toEqual([]);
    expect(paths({ ...base, operation: "ratio" })).toEqual(["ratioTo"]);
    for (const operation of ["sum", "average", "count", "change"]) {
      expect(paths({ ...base, operation, ratioTo: "in" }), operation).toEqual(["ratioTo"]);
    }
  });

  it("allows only the groupings of the operation and value", () => {
    for (const fields of [
      { groupBy: "month" }, { groupBy: "category" }, { groupBy: "merchant" }, { of: "in", groupBy: "merchant" },
      { operation: "average", groupBy: "category" }, { of: "net", groupBy: "month" }, { operation: "change", groupBy: "merchant" },
    ]) {
      expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual([]);
    }
    for (const fields of [
      { operation: "average", groupBy: "month" }, { operation: "change", groupBy: "month" },
      { of: "in", groupBy: "category" }, { of: "net", groupBy: "category" }, { of: "net", groupBy: "merchant" },
    ]) {
      expect(paths({ ...base, ...fields }), JSON.stringify(fields)).toEqual(["groupBy"]);
    }
  });
});

describe("inputs", () => {
  it("fills the defaults of a suggestion and applies the cross-field rules", () => {
    expect(proposeMetricInput.parse({ name: "A", operation: "sum", of: "out" })).toEqual({
      name: "A", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true,
    });
    expect(paths({ name: "A", operation: "ratio", of: "out" }, proposeMetricInput)).toEqual(["ratioTo"]);
    expect(paths({ name: "A", operation: "sum", of: "net", groupBy: "merchant" }, proposeMetricInput)).toEqual(["groupBy"]);
    expect(proposeMetricInput.safeParse({ ...base, value: 5 }).success).toBe(false);
  });

  it("takes a whole definition from the dashboard, and ids that are UUIDs", () => {
    expect(addMetricInput.parse(base)).toEqual(base);
    expect(addMetricInput.safeParse({ name: "A", operation: "sum", of: "out" }).success).toBe(false);
    expect(metricIdInput.safeParse({ id: "11111111-1111-4111-8111-111111111111" }).success).toBe(true);
    for (const value of [{ id: "../rules" }, {}, { id: "11111111-1111-4111-8111-111111111111", x: 1 }]) {
      expect(metricIdInput.safeParse(value).success).toBe(false);
    }
    expect(metricsInput.safeParse({}).success).toBe(true);
    expect(metricsInput.safeParse({ x: 1 }).success).toBe(false);
  });

  it("accepts a metric proposal beside the other kinds", () => {
    expect(proposalSchema.parse({ kind: "metric", metric: base })).toEqual({ kind: "metric", metric: base });
    expect(proposalSchema.safeParse({ kind: "rule", merchant: "Shop", category: "dining" }).success).toBe(true);
    expect(proposalSchema.safeParse({ kind: "goal", name: "Car", targetCents: 1, targetDate: null }).success).toBe(true);
    for (const bad of [
      { kind: "metric" }, { kind: "metric", metric: { ...base, operation: "ratio" } },
      { kind: "metric", metric: base, extra: 1 }, { kind: "metric", metric: { ...base, formula: "x" } },
    ]) {
      expect(proposalSchema.safeParse(bad).success).toBe(false);
    }
  });
});
