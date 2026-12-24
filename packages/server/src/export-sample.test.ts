// Spec 016, AC2: the exported summaries agree with the app's own on the sample data.
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { exportTable } from "@finapp/shared/export";
import { spendingByMonth } from "@finapp/shared/reports";
import { formatCents } from "@finapp/shared/money";
import { expect, it } from "vitest";
import { generateSampleData } from "./sample.ts";

const sample = generateSampleData("2026-12-22");
const data = { accounts: sample.accounts, transactions: sample.transactions, labels: sample.labels };
const source = { data, debts: [], budgets: {}, goals: {}, rules: {} };

it("cash-flow equals monthlyCashFlow", () => {
  expect(exportTable(source, "cash-flow").rows).toEqual(
    monthlyCashFlow(data.accounts, data.transactions, data.labels).map((m) => [m.month, m.inCents, m.outCents, m.netCents]),
  );
});

it("spending totals equal spendingByMonth", () => {
  const rows = exportTable(source, "spending").rows;
  const months = spendingByMonth(data);
  expect(months.length).toBeGreaterThan(1);
  for (const { month, total } of months) {
    const sum = rows.filter((r) => r[0] === month).reduce((cents, r) => cents + (r[2] as number), 0);
    expect(formatCents(sum), month).toBe(total);
  }
});
