// AC3: the dashboard's spending matches cash flow and the money flow report.
import { moneyFlowInput } from "@finapp/shared/agent-inputs";
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { formatCents } from "@finapp/shared/money";
import { moneyFlowReport, spendingByMonth } from "@finapp/shared/reports";
import { expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

it("agrees with cash flow and money flow for the sample data", () => {
  const data = generateSampleData("2026-12-22");
  const cash = monthlyCashFlow(data.accounts, data.transactions, data.labels);
  const spending = spendingByMonth(data);
  expect(spending.map((m) => [m.month, m.total])).toEqual(cash.map((m) => [m.month, formatCents(m.outCents)]));
  expect(spending.length).toBe(13);
  for (const item of spending) {
    const report = moneyFlowReport(data, moneyFlowInput.parse({ from: `${item.month}-01`, to: `${item.month}-31`, limit: 100 }));
    expect(item.groups).toEqual(report.goesTo.groups);
  }
});
