// The cost cuts found in the sample data (spec 014, AC5).
import { costCuts } from "@finapp/shared/cost-cuts";
import { describe, expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

describe("costCuts of the sample data", () => {
  it("finds the three subscriptions over three full months and skips unlabeled shopping", () => {
    const result = costCuts(generateSampleData("2026-12-22"));
    expect(result.months).toEqual(["2026-09", "2026-10", "2026-11"]);
    const subscriptions = result.cuts.filter((c) => c.kind === "subscription").map((c) => [c.name, c.savingCents]);
    expect(subscriptions).toEqual([["Ironworks Gym", 3500], ["Streamhaven", 1599], ["Tunevale", 1099]]);
    expect(result.unlabeledCents).toBeGreaterThan(0);
    expect(result.cuts.map((c) => c.category)).not.toContain("shopping");
  });
});
