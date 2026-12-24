// AC6: the spending limit of the sample data.
import { spendingLimit } from "@finapp/shared/spending-limit";
import { describe, expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

describe("the sample data's spending limit", () => {
  it("has nothing left to pay in debt or savings on 2026-12-22", () => {
    const { limit } = spendingLimit(generateSampleData("2026-12-22"));
    expect(limit).toMatchObject({
      payer: "Quillstone Design", periodStart: "2026-12-18", nextPayday: "2027-01-01", daysLeft: 10,
      debtCents: 0, savingsCents: 0,
    });
    expect(limit!.assumptions.find((a) => a.startsWith("Doesn't set money aside"))).toContain("$2,025.99");
  });

  it("expects debt payments and one savings transfer on 2026-12-14", () => {
    const { limit } = spendingLimit(generateSampleData("2026-12-14"));
    expect(limit).toMatchObject({ nextPayday: "2026-12-18", daysLeft: 4, debtCents: 43500, savingsCents: 40000 });
    expect(limit!.items.filter((i) => i.kind === "savings")).toMatchObject([{ date: "2026-12-16", amountCents: 40000, expected: true }]);
  });
});
