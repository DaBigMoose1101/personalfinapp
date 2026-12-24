// @vitest-environment jsdom
// The "Ways to cut costs" section.
import type { CostCuts } from "@finapp/shared/cost-cuts";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TOOL_PHRASES } from "./ChatSection.tsx";
import { CostCutsSection } from "./CostCutsSection.tsx";

const costCuts: CostCuts = {
  asOf: "2026-04-10",
  months: ["2026-01", "2026-02", "2026-03"],
  cuts: [
    { kind: "category", category: "dining", name: null, currentCents: 25000, targetCents: 20000, savingCents: 5000, lowestMonth: "2026-02" },
    { kind: "subscription", category: "subscriptions", name: "Streamhaven", currentCents: 1500, targetCents: 0, savingCents: 1500, lowestMonth: null },
    { kind: "fees", category: "fees", name: null, currentCents: 1167, targetCents: 0, savingCents: 1167, lowestMonth: null },
  ],
  totalCents: 7667,
  unlabeledCents: 2000,
  assumptions: ["First assumption.", "Second assumption."],
};
const show = (fields: Partial<CostCuts> = {}) => render(<CostCutsSection costCuts={{ ...costCuts, ...fields }} />);
const UNLABELED = "About $20.00 a month of spending has no label, so it isn't looked at. Label it to improve this list.";
const NEEDS_MONTHS = "Comparing categories and fees needs two full calendar months of transactions.";
const NONE = "No savings found in your labeled spending.";

afterEach(cleanup);

describe("CostCutsSection", () => {
  it("has a chat phrase and shows the headline, the months and a row of each kind", () => {
    expect(TOOL_PHRASES.get_cost_cuts).toBe("Looked for ways to cut costs");
    const { container } = show();
    expect(screen.getByRole("region", { name: "Ways to cut costs" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Ways to cut costs" })).toBeTruthy();
    const total = screen.getByText("You could save about $76.67 a month.");
    expect(total.className).toBe("total");
    expect(screen.getByText("Based on 3 full months, January 2026 to March 2026.").className).toBe("note");
    const table = screen.getByRole("table", { name: "Ways to cut costs" });
    expect(table.parentElement?.className).toBe("table-scroll");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["What to cut", "Now", "After", "Saves"]);
    expect(within(table).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(
      ["Spend less on dining, as in February 2026", "Cancel Streamhaven", "Avoid fees"],
    );
    const cells = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent));
    expect(cells).toEqual([["$250.00", "$200.00", "$50.00"], ["$15.00", "$0.00", "$15.00"], ["$11.67", "$0.00", "$11.67"]]);
    for (const cell of within(table).getAllByRole("cell")) expect(cell.className).toBe("amount");
    expect(screen.getByText(UNLABELED)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 3, name: "What these estimates assume" })).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(costCuts.assumptions);
    expect(container.querySelectorAll("details, [style]")).toHaveLength(0);
    const text = container.textContent ?? "";
    const order = ["You could save", "Based on", "Spend less", "About $20.00", "What these estimates assume"].map((t) => text.indexOf(t));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("says when nothing was found", () => {
    show({ cuts: [], totalCents: 0, unlabeledCents: 0 });
    expect(screen.getByText(NONE).className).toBe("");
    expect(screen.getByText("Based on 3 full months, January 2026 to March 2026.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(screen.queryByText(/has no label/)).toBeNull();
    expect(screen.queryByText(/You could save/)).toBeNull();
  });

  it("says when there are too few months, with and without data", () => {
    show({ asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] });
    expect(screen.getByText(NONE)).toBeTruthy();
    expect(screen.getByText(NEEDS_MONTHS).className).toBe("note");
    cleanup();
    show({ months: [], cuts: [costCuts.cuts[1]!], totalCents: 1500, unlabeledCents: 0 });
    expect(screen.getByText(NEEDS_MONTHS)).toBeTruthy();
    expect(screen.getByText("You could save about $15.00 a month.")).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: "Cancel Streamhaven" })).toBeTruthy();
  });

  it("counts two months, and shows unlabeled spending without cuts", () => {
    show({ months: ["2025-12", "2026-01"], cuts: [], totalCents: 0 });
    expect(screen.getByText("Based on 2 full months, December 2025 to January 2026.")).toBeTruthy();
    expect(screen.getByText(UNLABELED)).toBeTruthy();
  });

  it("shows a hostile name as text", () => {
    const { container } = show({ cuts: [{ ...costCuts.cuts[1]!, name: "<img src=x>" }] });
    expect(screen.getByRole("rowheader").textContent).toBe("Cancel <img src=x>");
    expect(container.querySelector("img")).toBeNull();
  });
});
