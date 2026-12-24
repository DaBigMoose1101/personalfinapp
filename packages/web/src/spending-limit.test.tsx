// @vitest-environment jsdom
// AC9: the spending limit section.
import type { SpendingLimit } from "@finapp/shared/spending-limit";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { TOOL_PHRASES } from "./ChatSection.tsx";
import { SpendingLimitSection } from "./SpendingLimitSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const limit: SpendingLimit = {
  payer: "Quillstone Design", periodStart: "2026-12-18", nextPayday: "2027-01-01", daysLeft: 10,
  incomeCents: 235000, billsCents: 100000, debtCents: 32500, savingsCents: 0, spentCents: 22500,
  leftCents: 80000, perDayCents: 8000, perWeekCents: 56000, shortfallCents: 0,
  items: [
    { date: "2026-12-18", name: "Quillstone Design", kind: "income", amountCents: 235000, expected: false },
    { date: "2026-12-23", name: HOSTILE, kind: "bill", amountCents: 100000, expected: true },
    { date: "2026-12-24", name: "Lender", kind: "debt", amountCents: 32500, expected: true },
    { date: "2026-12-26", name: "Fund", kind: "savings", amountCents: 100, expected: false },
  ],
  assumptions: ["First thing.", "Second thing."],
};
const show = (fields: Partial<SpendingLimit> = {}) =>
  render(<SpendingLimitSection result={{ asOf: "2026-12-22", limit: { ...limit, ...fields } }} />);
const cells = (name: string) =>
  within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));

describe("SpendingLimitSection", () => {
  it("gives the daily and weekly limit and where it stands", () => {
    show();
    expect(TOOL_PHRASES.get_spending_limit).toBe("Looked at your spending limit");
    expect(screen.getByRole("heading", { level: 2, name: "Spending limit" })).toBeTruthy();
    expect(screen.getByText("You can spend $80.00 a day, or $560.00 a week.")).toBeTruthy();
    expect(screen.getByText("As of Dec 22, 2026. Next payday: Jan 1, 2027, in 10 days, from Quillstone Design.").className).toBe("note");
    expect(screen.queryByText(/You are short/)).toBeNull();
  });

  it("says until your next payday when fewer than 7 days are left", () => {
    show({ daysLeft: 3, perWeekCents: 24000 });
    expect(screen.getByText("You can spend $80.00 a day, or $240.00 until your next payday.")).toBeTruthy();
    expect(screen.queryByText(/a week\./)).toBeNull();
  });

  it("says a week when exactly 7 days are left", () => {
    show({ daysLeft: 7 });
    expect(screen.getByText("You can spend $80.00 a day, or $560.00 a week.")).toBeTruthy();
  });

  it("uses the singular for one day", () => {
    show({ daysLeft: 1, perWeekCents: 8000 });
    expect(screen.getByText("You can spend $80.00 a day, or $80.00 until your next payday.")).toBeTruthy();
    expect(screen.getByText("As of Dec 22, 2026. Next payday: Jan 1, 2027, in 1 day, from Quillstone Design.")).toBeTruthy();
    expect(screen.getByText("Left to spend is divided by 1 day.")).toBeTruthy();
  });

  it("shows the shortfall and a negative amount left", () => {
    show({ leftCents: -12000, perDayCents: 0, perWeekCents: 0, shortfallCents: 12000 });
    expect(screen.getByText("You are short by $120.00 for this pay period.")).toBeTruthy();
    expect(screen.getByText("You can spend $0.00 a day, or $0.00 a week.")).toBeTruthy();
    expect(cells("The numbers behind it").at(-1)).toEqual(["Left to spend", "-$120.00"]);
  });

  it("shows the numbers behind it", () => {
    show();
    expect(screen.getByRole("heading", { level: 3, name: "The numbers behind it" })).toBeTruthy();
    expect(cells("The numbers behind it")).toEqual([
      ["Item", "Amount"],
      ["Expected income", "$2,350.00"],
      ["Bills", "-$1,000.00"],
      ["Debt payments", "-$325.00"],
      ["Savings", "$0.00"],
      ["Already spent", "-$225.00"],
      ["Left to spend", "$800.00"],
    ]);
    expect(screen.getByText("Left to spend is divided by 10 days.")).toBeTruthy();
  });

  it("lists what is counted, names as text", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 3, name: "What is counted this pay period" })).toBeTruthy();
    expect(cells("What is counted this pay period")).toEqual([
      ["Date", "Name", "Type", "Status", "Amount"],
      ["Dec 18, 2026", "Quillstone Design", "Income", "Done", "$2,350.00"],
      ["Dec 23, 2026", HOSTILE, "Bill", "Expected", "-$1,000.00"],
      ["Dec 24, 2026", "Lender", "Debt payment", "Expected", "-$325.00"],
      ["Dec 26, 2026", "Fund", "Savings", "Done", "-$1.00"],
    ]);
    expect(container.querySelector("img, [style]")).toBeNull();
    for (const th of container.querySelectorAll("th")) expect(["col", "row"]).toContain(th.getAttribute("scope"));
    expect(container.querySelectorAll(".table-scroll")).toHaveLength(2);
    const row = within(screen.getByRole("table", { name: "What is counted this pay period" })).getAllByRole("row")[1]!;
    expect([...row.children].map((c) => c.className)).toEqual(["date", "name-cell", "", "", "amount"]);
  });

  it("leaves a gap between the numbers table and the line under it", () => {
    show();
    const line = screen.getByText("Left to spend is divided by 10 days.");
    expect(line.previousElementSibling!.className).toBe("table-scroll");
    const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");
    expect(styles).toMatch(/\.table-scroll \+ p \{\s*margin-top: 0\.5rem;\s*\}/);
  });

  it("always shows the assumptions as a list, after the tables", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 3, name: "What this limit assumes" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["First thing.", "Second thing."]);
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual(
      ["Spending limit", "The numbers behind it", "What is counted this pay period", "What this limit assumes"]);
  });

  it("says what is needed when there is no limit", () => {
    render(<SpendingLimitSection result={{ asOf: null, limit: null }} />);
    expect(screen.getByRole("heading", { level: 2, name: "Spending limit" })).toBeTruthy();
    expect(screen.getByText("A spending limit needs income that repeats, such as a paycheck.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
