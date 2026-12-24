// @vitest-environment jsdom
// AC10: the forecast and recurring sections.
import type { CashForecast, Forecast, Recurring } from "@finapp/shared/forecast";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { TOOL_PHRASES } from "./ChatSection.tsx";
import { ForecastSection } from "./ForecastSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const item = (fields: Partial<Recurring>): Recurring => ({
  name: "Shop", direction: "out", category: "utilities", every: "month", amountCents: 12000, varies: false,
  lastDate: "2026-12-01", nextDate: "2027-01-01", ...fields,
});
const point = (days: number, date: string, balanceCents: number) => ({
  days, date, inCents: 100000, billsCents: 20000, otherCents: 3000, balanceCents,
});
const forecast: Forecast = {
  startCents: 50000,
  points: [point(30, "2027-01-21", 127000), point(60, "2027-02-20", 204000), point(90, "2027-03-22", 281000)],
  lowest: { date: "2027-01-14", balanceCents: 123456 },
  upcoming: [
    { date: "2027-01-01", name: HOSTILE, direction: "out", amountCents: 12000 },
    { date: "2027-01-01", name: "Employer", direction: "in", amountCents: 235000 },
  ],
  assumptions: ["First thing.", "Second thing."],
};
const full: CashForecast = {
  asOf: "2026-12-22", unavailable: null, forecast,
  recurring: [
    item({ name: "Employer", direction: "in", category: "income", every: "two-weeks", amountCents: 235000 }),
    item({ name: HOSTILE, every: "week", varies: true }),
    item({ name: "Twice", every: "half-month", category: null }),
    item({ name: "Monthly" }),
  ],
};
const cells = (name: string) =>
  within(screen.getByRole("table", { name })).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));

describe("ForecastSection", () => {
  it("shows the estimate, the lowest point and the table", () => {
    render(<ForecastSection forecast={full} />);
    expect(TOOL_PHRASES.get_forecast).toBe("Looked at your cash forecast");
    expect(screen.getByRole("heading", { level: 2, name: "Cash forecast" })).toBeTruthy();
    expect(screen.getByText("An estimate for the 90 days after Dec 22, 2026.")).toBeTruthy();
    expect(screen.getByText("Lowest point: $1,234.56 on Jan 14, 2027.")).toBeTruthy();
    expect(screen.queryByText("You could run short of cash.")).toBeNull();
    expect(cells("Cash forecast")).toEqual([
      ["By", "Money in", "Bills", "Other spending", "Cash left"],
      ["Jan 21, 2027", "$1,000.00", "$200.00", "$30.00", "$1,270.00"],
      ["Feb 20, 2027", "$1,000.00", "$200.00", "$30.00", "$2,040.00"],
      ["Mar 22, 2027", "$1,000.00", "$200.00", "$30.00", "$2,810.00"],
    ]);
  });

  it("warns in words about a negative lowest point", () => {
    render(<ForecastSection forecast={{ ...full, forecast: { ...forecast, lowest: { date: "2027-01-14", balanceCents: -5 } } }} />);
    expect(screen.getByText("Lowest point: -$0.05 on Jan 14, 2027.")).toBeTruthy();
    expect(screen.getByText("You could run short of cash.")).toBeTruthy();
  });

  it("always shows the assumptions and the next 30 days", () => {
    const { container } = render(<ForecastSection forecast={full} />);
    expect(screen.getByRole("heading", { level: 3, name: "What this assumes" })).toBeTruthy();
    expect(screen.getByText("First thing.").tagName).toBe("LI");
    expect(screen.getByText("Second thing.").tagName).toBe("LI");
    expect(container.querySelector("details")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "Expected in the next 30 days" })).toBeTruthy();
    expect(cells("Expected in the next 30 days")).toEqual([
      ["Date", "Name", "Amount"],
      ["Jan 1, 2027", HOSTILE, "-$120.00"],
      ["Jan 1, 2027", "Employer", "$2,350.00"],
    ]);
  });

  it("marks the key figure, the warning, dates and names for styling", () => {
    render(<ForecastSection forecast={{ ...full, forecast: { ...forecast, lowest: { date: "2027-01-14", balanceCents: -5 } } }} />);
    expect(screen.getByText("Lowest point: -$0.05 on Jan 14, 2027.").className).toBe("total");
    expect(screen.getByText("You could run short of cash.").className).toBe("total");
    const classesOf = (name: string, column: number) =>
      within(screen.getByRole("table", { name })).getAllByRole("row").slice(1).map((r) => r.children[column]!.className);
    for (const [name, column] of [["Cash forecast", 0], ["Expected in the next 30 days", 0], ["Recurring income and bills", 4], ["Recurring income and bills", 5]] as const) {
      expect(new Set(classesOf(name, column)), `${name} ${column}`).toEqual(new Set(["date"]));
    }
    for (const [name, column] of [["Expected in the next 30 days", 1], ["Recurring income and bills", 0]] as const) {
      expect(new Set(classesOf(name, column)), `${name} ${column}`).toEqual(new Set(["name-cell"]));
    }
  });

  it("says when nothing recurring is expected", () => {
    render(<ForecastSection forecast={{ ...full, recurring: [], forecast: { ...forecast, upcoming: [] } }} />);
    expect(screen.getByText("Nothing recurring is expected.")).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Expected in the next 30 days" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Recurring income and bills" })).toBeNull();
  });

  it("lists the recurring items, names as text", () => {
    const { container } = render(<ForecastSection forecast={full} />);
    expect(screen.getByRole("heading", { level: 2, name: "Recurring income and bills" })).toBeTruthy();
    expect(cells("Recurring income and bills")).toEqual([
      ["Name", "Category", "Repeats", "Usual amount", "Last", "Next"],
      ["Employer", "Income", "Every 2 weeks", "$2,350.00", "Dec 1, 2026", "Jan 1, 2027"],
      [HOSTILE, "Utilities", "Every week", "about -$120.00", "Dec 1, 2026", "Jan 1, 2027"],
      ["Twice", "Unlabeled", "Twice a month", "-$120.00", "Dec 1, 2026", "Jan 1, 2027"],
      ["Monthly", "Utilities", "Every month", "-$120.00", "Dec 1, 2026", "Jan 1, 2027"],
    ]);
    expect(container.querySelector("img, [style]")).toBeNull();
    for (const th of container.querySelectorAll("th")) expect(["col", "row"]).toContain(th.getAttribute("scope"));
  });

  it.each([
    ["no-cash-account", "Add a checking or savings account to see a forecast."],
    ["short-history", "A forecast needs at least 30 days of transactions."],
  ] as const)("explains %s, still listing recurring items", (unavailable, message) => {
    render(<ForecastSection forecast={{ ...full, unavailable, forecast: null }} />);
    expect(screen.getByRole("heading", { level: 2, name: "Cash forecast" })).toBeTruthy();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Cash forecast" })).toBeNull();
    expect(screen.getByRole("table", { name: "Recurring income and bills" })).toBeTruthy();
  });
});
