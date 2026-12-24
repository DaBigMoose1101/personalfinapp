// AC7: the spending limit of the sample data.
import { spendingLimit, type SpendingLimit } from "@finapp/shared/spending-limit";
import { describe, expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

const rent = (limit: SpendingLimit) => limit.items.filter((i) => i.name === "Birchwood Apartments");
const RENT = [{ date: "2026-12-01", kind: "bill", amountCents: 165000, expected: false }];
const pay = (limit: SpendingLimit) => limit.items.filter((i) => i.name === "Quillstone Design").map((i) => [i.date, i.expected]);

describe("the sample data's spending limit", () => {
  it("covers all of December as of 2026-12-22", () => {
    const limit = spendingLimit(generateSampleData("2026-12-22")).limit!;
    expect(limit).toMatchObject({ month: "2026-12", daysLeft: 10, debtCents: 43500, savingsCents: 40000 });
    expect(pay(limit)).toEqual([["2026-12-04", false], ["2026-12-18", false]]);
    expect(rent(limit)).toMatchObject(RENT);
    expect(rent(limit)).toHaveLength(1);
    expect(limit.assumptions.find((a) => a.startsWith("Leaves "))).toContain("$2,025.99");
  });

  it("expects the second pay and the savings transfer as of 2026-12-14", () => {
    const limit = spendingLimit(generateSampleData("2026-12-14")).limit!;
    expect(limit).toMatchObject({ month: "2026-12", daysLeft: 18, savingsCents: 40000 });
    expect(rent(limit)).toMatchObject(RENT);
    expect(pay(limit)).toEqual([["2026-12-04", false], ["2026-12-18", true]]);
    expect(limit.items.filter((i) => i.kind === "savings")).toMatchObject([{ date: "2026-12-16", amountCents: 40000, expected: true }]);
  });
});
