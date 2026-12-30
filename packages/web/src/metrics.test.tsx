// @vitest-environment jsdom
// Spec 015, AC9: the metric sections.
import type { MetricResult } from "@finapp/shared/metrics";
import type { OverviewMetric, OverviewMetricProposal, OverviewTransaction } from "@finapp/shared/overview";
import type { MetricSpec } from "@finapp/shared/schemas";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { metricSummary, MetricsSection } from "./MetricsSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
  name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true, ...fields,
});
const result = (fields: Partial<MetricResult> = {}): MetricResult => ({
  unit: "cents", months: { from: "2026-01", to: "2026-03" }, previousMonths: null,
  rows: [{ name: null, value: 7500, percent: null }], rest: null, ...fields,
});
const metric = (fields: Partial<MetricSpec> = {}, data: Partial<MetricResult> = {}, id = "m1"): OverviewMetric => ({
  id, spec: spec(fields), result: result(data),
});
const txn = (merchant: string | null, id: string): OverviewTransaction => ({
  id, accountId: "a", date: "2026-01-01", amountCents: -1, description: "x", merchant, pending: false,
  pendingTransactionId: null, receipt: null, category: null,
});

type Props = Parameters<typeof MetricsSection>[0];
function show(props: Partial<Props> = {}) {
  const onChange = vi.fn();
  const all: Props = { metrics: [], proposals: [], categories: ["Kids"], transactions: [], saving: false, onChange, ...props };
  const view = render(<MetricsSection {...all} />);
  return { onChange, ...view, update: (next: Partial<Props>) => view.rerender(<MetricsSection {...all} {...next} />) };
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const maybe = (name: string) => screen.queryByLabelText(name);
const set = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const options = (name: string) => [...(screen.getByLabelText(name) as HTMLSelectElement).options].map((o) => o.textContent);
const add = () => fireEvent.click(screen.getByText("Add metric"));
const rows = (name: string) =>
  within(screen.getByRole("table", { name })).getAllByRole("row").slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));

describe("metricSummary", () => {
  it.each([
    [spec(), "Total money out, over the newest 3 full months"],
    [spec({ operation: "average", of: "in" }), "Average money in per month, over the newest 3 full months"],
    [spec({ operation: "count" }), "Number of transactions with money out, over the newest 3 full months"],
    [spec({ operation: "count", of: "net" }), "Number of transactions with money in or out, over the newest 3 full months"],
    [spec({ operation: "ratio", ratioTo: "in" }), "Money out as a share of all money in, over the newest 3 full months"],
    [spec({ operation: "ratio", of: "net", ratioTo: "out" }), "Net money as a share of all money out, over the newest 3 full months"],
    [spec({ operation: "change" }), "Change in money out, over the newest 3 full months, compared with the 3 months before"],
    [spec({ operation: "change", months: 1 }), "Change in money out, over the newest full month, compared with the month before"],
    [spec({ category: "dining", merchant: "Bistro", groupBy: "month" }), "Total money out in Dining at Bistro, by month, over the newest 3 full months"],
    [spec({ groupBy: "category", fullMonths: false }), "Total money out, by category, over the newest 3 months"],
    [spec({ category: "Kids", groupBy: "merchant", months: 1, fullMonths: false }), "Total money out in Kids, by merchant, over the newest month"],
  ])("describes %o", (definition, text) => {
    expect(metricSummary(definition)).toBe(text);
  });
});

describe("the list", () => {
  it("says there are none yet and offers the form, without suggestions", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 2, name: "Your metrics" })).toBeTruthy();
    expect(screen.getByText('No metrics yet. Add one below, or ask your agent for one, such as "track the share of my income I save".')).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Suggested metrics" })).toBeNull();
    const details = container.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Add a metric");
  });

  it("shows the name, summary, months and a single value", () => {
    const { container } = show({ metrics: [metric()] });
    const card = container.querySelector("figure")!;
    for (const part of ["Dining", "Total money out, over the newest 3 full months", "January 2026 to March 2026", "$75.00"]) {
      expect(card.textContent).toContain(part);
    }
    expect(within(card).queryByRole("table")).toBeNull();
  });

  it.each<[string, Partial<MetricSpec>, Partial<MetricResult>, string]>([
    ["a count", { operation: "count" }, { unit: "count", rows: [{ name: null, value: 1234, percent: null }] }, "1,234"],
    ["a percent", { operation: "ratio", ratioTo: "in" }, { unit: "percent", rows: [{ name: null, value: 91.7, percent: null }] }, "91.7%"],
    ["no value", { operation: "ratio", ratioTo: "in" }, { unit: "percent", rows: [{ name: null, value: null, percent: null }] }, "Not available"],
    ["a rise", { operation: "change" }, { rows: [{ name: null, value: 5000, percent: 25 }] }, "+$50.00 (+25.0%)"],
    ["a fall", { operation: "change" }, { rows: [{ name: null, value: -5000, percent: -20 }] }, "-$50.00 (-20.0%)"],
    ["no percent", { operation: "change" }, { rows: [{ name: null, value: 5000, percent: null }] }, "+$50.00"],
    ["no change", { operation: "change" }, { rows: [{ name: null, value: 0, percent: 0 }] }, "$0.00 (0.0%)"],
    ["no data", {}, { months: null, rows: [] }, "Not enough data yet."],
  ])("shows %s", (_label, definition, data, text) => {
    const { container } = show({ metrics: [metric(definition, data)] });
    const figure = container.querySelector("figure")!;
    expect([...figure.querySelectorAll("p")].map((p) => p.textContent)).toContain(text);
  });

  it("tables groups with the rest, and names what has no name", () => {
    show({ metrics: [metric({ groupBy: "category" }, {
      rows: [{ name: "dining", value: 200, percent: null }, { name: null, value: 100, percent: null }],
      rest: { groups: 3, value: 50, percent: null },
    })] });
    expect(rows("Dining")).toEqual([["Dining", "$2.00"], ["Unlabeled", "$1.00"], ["All others (3)", "$0.50"]]);
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Category", "Value"]);
  });

  it("tables merchants and months", () => {
    show({ metrics: [
      metric({ name: "A", groupBy: "merchant" }, { rows: [{ name: "Bistro", value: 200, percent: null }, { name: null, value: 1, percent: null }] }),
      metric({ name: "B", groupBy: "month" }, { months: { from: "2026-01", to: "2026-01" }, rows: [{ name: "2026-01", value: 200, percent: null }] }, "m2"),
    ] });
    expect(rows("A")).toEqual([["Bistro", "$2.00"], ["No merchant", "$0.01"]]);
    expect(rows("B")).toEqual([["January 2026", "$2.00"]]);
  });

  it("says when a grouped metric has nothing to show, in its own paragraph", () => {
    const { container } = show({ metrics: [metric({ groupBy: "merchant" }, { rows: [], rest: null })] });
    const figure = container.querySelector("figure")!;
    expect([...figure.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "Total money out, by merchant, over the newest 3 full months", "January 2026 to March 2026", "Nothing to show for this period.",
    ]);
    expect(figure.querySelector("p p")).toBeNull();
  });

  it("shows hostile names as text", () => {
    const hostile = metric({ name: HOSTILE, groupBy: "merchant", merchant: HOSTILE }, { rows: [{ name: HOSTILE, value: 1, percent: null }] });
    const { container } = show({ metrics: [hostile], proposals: [{ ...hostile, id: "p", replaces: false }], transactions: [txn(HOSTILE, "1")] });
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain(HOSTILE);
    expect(options("Merchant")).toContain(HOSTILE);
  });

  it("removes a metric unless saving", () => {
    const view = show({ metrics: [metric()] });
    const button = screen.getByRole("button", { name: "Remove metric Dining" });
    fireEvent.click(button);
    expect(view.onChange).toHaveBeenCalledWith("/api/metrics/remove", { id: "m1" });
    view.update({ metrics: [metric()], saving: true });
    fireEvent.click(button);
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(false);
    expect(view.onChange).toHaveBeenCalledTimes(1);
  });
});

describe("suggestions", () => {
  const proposal: OverviewMetricProposal = { ...metric({}, {}, "p1"), replaces: true };

  it("previews the result and says what it replaces", () => {
    const { container } = show({ proposals: [proposal, { ...proposal, id: "p2", spec: spec({ name: "Other" }), replaces: false }] });
    const section = screen.getByRole("heading", { level: 2, name: "Suggested metrics" }).closest("section")!;
    const [first, second] = [...section.querySelectorAll("figure")];
    expect(first!.textContent).toContain("Total money out, over the newest 3 full months");
    expect(first!.textContent).toContain("$75.00");
    expect(first!.textContent).toContain("Replaces your current metric with this name.");
    expect(second!.textContent).not.toContain("Replaces your");
    expect(container.querySelectorAll("figure")).toHaveLength(2);
  });

  it("approves and rejects unless saving", () => {
    const view = show({ proposals: [proposal] });
    const approve = screen.getByRole("button", { name: "Approve metric Dining" });
    const reject = screen.getByRole("button", { name: "Reject metric Dining" });
    fireEvent.click(approve);
    fireEvent.click(reject);
    expect(view.onChange.mock.calls).toEqual([["/api/metrics/approve", { id: "p1" }], ["/api/metrics/reject", { id: "p1" }]]);
    view.update({ proposals: [proposal], saving: true });
    for (const button of [approve, reject]) {
      fireEvent.click(button);
      expect(button.getAttribute("aria-disabled")).toBe("true");
    }
    expect(view.onChange).toHaveBeenCalledTimes(2);
  });
});

describe("the form", () => {
  const transactions = [txn("Cafe", "1"), txn("Bistro", "2"), txn("Cafe", "3"), txn(null, "4"), txn("__proto__", "5")];

  it("starts with its defaults and offers only what exists", () => {
    show({ transactions });
    expect([field("Name").value, field("Calculate").value, field("Of").value, field("Group by").value,
      field("Category").value, field("Merchant").value, field("Months").value, field("Only full months").checked])
      .toEqual(["", "sum", "out", "none", "", "", "3", true]);
    expect(maybe("As a share of")).toBeNull();
    expect(options("Calculate")).toEqual(["Total", "Average per month", "Number of transactions", "Share", "Change"]);
    expect(options("Of")).toEqual(["Money in", "Money out", "Net"]);
    expect(options("Group by")).toEqual(["Nothing", "Month", "Category", "Merchant"]);
    expect(options("Merchant")).toEqual(["All", "Bistro", "Cafe"]);
    const categories = options("Category");
    expect(categories.slice(0, 1)).toEqual(["All"]);
    expect(categories).toContain("Dining");
    expect(categories.at(-1)).toBe("Kids");
    for (const never of ["Transfer", "Card payment", "Loan payment"]) expect(categories).not.toContain(never);
  });

  it("offers only the allowed groupings and returns to Nothing", () => {
    show();
    set("Group by", "category");
    set("Of", "in");
    expect(options("Group by")).toEqual(["Nothing", "Month", "Merchant"]);
    expect(field("Group by").value).toBe("none");
    set("Of", "out");
    expect(field("Group by").value).toBe("none");
    set("Group by", "month");
    set("Calculate", "average");
    expect(options("Group by")).toEqual(["Nothing", "Category", "Merchant"]);
    expect(field("Group by").value).toBe("none");
  });

  it("sends the definition without unused fields, name trimmed", () => {
    const { onChange } = show({ transactions });
    set("Name", "  Coffee  ");
    add();
    expect(onChange.mock.calls[0]).toStrictEqual(["/api/metrics/add",
      { name: "Coffee", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true }]);
    set("Calculate", "ratio");
    expect(options("As a share of")).toEqual(["All money in", "All money out"]);
    set("Category", "dining");
    set("Merchant", "Cafe");
    set("Months", " 12 ");
    fireEvent.click(field("Only full months"));
    add();
    expect(onChange.mock.calls[1]).toStrictEqual(["/api/metrics/add", {
      name: "Coffee", operation: "ratio", of: "out", ratioTo: "in", groupBy: "none", months: 12, fullMonths: false,
      category: "dining", merchant: "Cafe",
    }]);
    set("Calculate", "sum");
    add();
    expect(onChange.mock.calls[2]![1]).not.toHaveProperty("ratioTo");
  });

  it.each(["", "   ", "a".repeat(61), "card 1234567890123456"])("refuses the name %j", (name) => {
    const { onChange } = show();
    set("Name", name);
    add();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Enter a name of 1 to 60 characters, without long numbers.");
    expect(field("Name").getAttribute("aria-describedby")).toBe(alert.id);
    expect(field("Name").getAttribute("aria-invalid")).toBe("true");
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each(["", "0", "37", "1.5", "-1", "abc", "1e1"])("refuses %j months", (months) => {
    const { onChange } = show();
    set("Name", "x");
    set("Months", months);
    add();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Enter a whole number from 1 to 36.");
    expect(field("Months").getAttribute("aria-describedby")).toBe(alert.id);
    expect(onChange).not.toHaveBeenCalled();
    set("Months", "36");
    add();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("keeps its values until a metric with the submitted name appears", () => {
    const view = show();
    set("Name", " Coffee ");
    set("Calculate", "count");
    add();
    view.update({ metrics: [metric({ name: "Other" })] });
    view.update({ metrics: [], saving: true });
    view.update({ metrics: [] });
    expect([field("Name").value, field("Calculate").value]).toEqual([" Coffee ", "count"]);
    view.update({ metrics: [metric({ name: "Coffee" })] });
    expect([field("Name").value, field("Calculate").value]).toEqual(["", "sum"]);
  });

  it("keeps its values when the name was already taken", () => {
    const view = show({ metrics: [metric()] });
    set("Name", "Dining");
    add();
    view.update({ metrics: [metric()] });
    expect(field("Name").value).toBe("Dining");
  });

  it("sends nothing while saving", () => {
    const { onChange } = show({ saving: true });
    set("Name", "x");
    add();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Add metric").getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Add metric").hasAttribute("disabled")).toBe(false);
  });
});
