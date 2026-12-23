// AC5: the two summary reports agree on a year of sample data.
import { cashFlowInput, moneyFlowInput } from "@finapp/shared/agent-inputs";
import { cashFlowReport, moneyFlowReport } from "@finapp/shared/reports";
import { describe, expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

describe("reports on the sample data", () => {
  const data = generateSampleData("2026-12-22");

  it.each(["category", "merchant"] as const)("give the same monthly totals, grouped by %s", (groupBy) => {
    const cash = cashFlowReport(data, cashFlowInput.parse({ months: 36 }));
    expect(cash.months.length).toBeGreaterThanOrEqual(12);
    for (const { month, ...totals } of cash.months) {
      const [year, number] = month.split("-").map(Number);
      const to = `${month}-${new Date(Date.UTC(year!, number!, 0)).getUTCDate()}`;
      const report = moneyFlowReport(data, moneyFlowInput.parse({ from: `${month}-01`, to, groupBy }));
      expect(report.totals).toEqual(totals);
    }
  });
});
