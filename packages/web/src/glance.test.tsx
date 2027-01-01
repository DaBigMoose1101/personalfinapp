// @vitest-environment jsdom
// Spec 024, AC11: the "At a glance" section.
import type { WeeklyBudget } from "@finapp/shared/weekly-budget";
import { cleanup, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GlanceSection } from "./GlanceSection.tsx";

afterEach(cleanup);

type Budget = NonNullable<WeeklyBudget["budget"]>;
const budget: Budget = { leftAtStartCents: 280000, daysLeft: 11, days: 7, budgetCents: 10000, remainingCents: 7500, shortfallCents: 0 };
const WEEK: WeeklyBudget = {
  month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: "2026-12-22", spentCents: 2500, budget,
};
const show = (fields: Partial<WeeklyBudget> = {}) => render(<GlanceSection week={{ ...WEEK, ...fields }} />);
const rows = () =>
  within(screen.getByRole("table", { name: "At a glance" })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
const paragraphs = (container: HTMLElement) => [...container.querySelectorAll("p")].map((p) => p.textContent);
const NO_BUDGET = "There is no weekly budget, because it needs income that repeats, such as a paycheck.";

describe("GlanceSection", () => {
  it("shows a full week with money left", () => {
    const { container } = show();
    expect(screen.getByRole("region", { name: "At a glance" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "At a glance" }).id).toBe("glance-heading");
    expect(rows()).toEqual([["Item", "Amount"], ["Budget this week", "$100.00"], ["Spent so far", "$25.00"], ["Left this week", "$75.00"]]);
    expect(paragraphs(container)).toEqual(["This week: Dec 21, 2026 to Dec 27, 2026.", "Newest bank data: Dec 22, 2026."]);
    expect(container.querySelector("p.note")!.textContent).toBe("Newest bank data: Dec 22, 2026.");
    for (const p of container.querySelectorAll("p")) expect(p.childNodes).toHaveLength(1);
    const wrap = screen.getByRole("table").parentElement!;
    expect([wrap.className, wrap.getAttribute("tabindex")]).toEqual(["table-scroll", "0"]);
    for (const row of screen.getAllByRole("row").slice(1)) {
      expect([row.children[0]!.tagName, row.children[0]!.getAttribute("scope"), row.children[1]!.className]).toEqual(["TH", "row", "amount"]);
    }
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("keeps a gap above the table and between the paragraphs", () => {
    const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");
    expect(styles).toMatch(
      /section\[aria-labelledby="glance-heading"\] p \+ \.table-scroll,\s*section\[aria-labelledby="glance-heading"\] p \+ p \{\s*margin-top: 0\.5rem;\s*\}/);
  });

  it("says exactly nothing is left", () => {
    show({ spentCents: 10000, budget: { ...budget, remainingCents: 0 } });
    expect(rows()[3]).toEqual(["Left this week", "$0.00"]);
  });

  it("says over budget in words", () => {
    show({ spentCents: 12000, budget: { ...budget, remainingCents: -2000 } });
    expect(rows().slice(3)).toEqual([["Over budget", "$20.00"]]);
  });

  it("shows the month's shortfall", () => {
    show({ budget: { ...budget, budgetCents: 0, remainingCents: -2500, shortfallCents: 20500 } });
    expect(rows().slice(1)).toEqual([
      ["Budget this week", "$0.00"], ["Spent so far", "$25.00"], ["Over budget", "$25.00"], ["Short for December 2026", "$205.00"],
    ]);
  });

  it("explains there is no budget without income", () => {
    const { container } = show({ budget: null });
    expect(rows().slice(1)).toEqual([["Budget this week", "None"], ["Spent so far", "$25.00"]]);
    expect(paragraphs(container)).toEqual(["This week: Dec 21, 2026 to Dec 27, 2026.", NO_BUDGET, "Newest bank data: Dec 22, 2026."]);
  });

  it("says there are no transactions", () => {
    const { container } = show({ budget: null, newestDate: null, spentCents: 0 });
    expect(rows().slice(1)).toEqual([["Budget this week", "None"], ["Spent so far", "$0.00"]]);
    expect(paragraphs(container)).toEqual(["This week: Dec 21, 2026 to Dec 27, 2026.", "No transactions yet."]);
    expect(container.querySelector("p.note")!.textContent).toBe("No transactions yet.");
  });

  it("warns about old data", () => {
    const { container } = show({ newestDate: "2026-12-20" });
    expect(paragraphs(container)[1]).toBe(
      "Newest bank data: Dec 20, 2026. Nothing from this week has arrived yet, so the amount spent may be too low.");
  });

  it("doesn't warn when the newest data is from the week's first day", () => {
    const { container } = show({ newestDate: "2026-12-21" });
    expect(paragraphs(container)[1]).toBe("Newest bank data: Dec 21, 2026.");
  });

  it("names the one day of a one-day week", () => {
    const { container } = show({ month: "2026-03", firstDate: "2026-03-01", lastDate: "2026-03-01", budget: null, newestDate: null });
    expect(paragraphs(container)[0]).toBe("This week: Mar 1, 2026. Only the days in March 2026 count.");
  });

  it("says only this month's days count in a short week", () => {
    const { container } = show({ firstDate: "2026-12-28", lastDate: "2026-12-31" });
    expect(paragraphs(container)[0]).toBe("This week: Dec 28, 2026 to Dec 31, 2026. Only the days in December 2026 count.");
  });
});
