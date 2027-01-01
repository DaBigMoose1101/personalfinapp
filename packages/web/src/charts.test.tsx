// @vitest-environment jsdom
// AC11: the drawings and the Charts section.
import type { ChartData } from "@finapp/shared/charts";
import type { OverviewChart } from "@finapp/shared/overview";
import type { ChartSpec } from "@finapp/shared/schemas";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Chart, chartScale, HEIGHT, PLOT, shortMonth } from "./Chart.tsx";
import { chartNote, ChartsSection } from "./ChartsSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const months = (...values: number[][]): ChartData => ({
  months: { from: "2026-01", to: `2026-${String(values.length).padStart(2, "0")}` },
  points: values.map((cents, i) => ({ name: `2026-${String(i + 1).padStart(2, "0")}`, cents })),
  rest: null,
});
const chart = (spec: Partial<ChartSpec> = {}, data: ChartData = months([100], [200]), id = "c1"): OverviewChart => ({
  id,
  spec: { title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12, ...spec },
  data,
});
const show = (charts: OverviewChart[], saving = false, onChange = vi.fn()) => ({
  onChange,
  ...render(<ChartsSection charts={charts} accounts={[]} transactions={[]} categories={[]} saving={saving} onChange={onChange} />),
});
const attr = (element: Element, name: string) => Number(element.getAttribute(name));
const texts = (container: Element, selector: string) => [...container.querySelectorAll(selector)].map((e) => e.textContent);
const rows = (name: string) =>
  within(screen.getByRole("table", { name })).getAllByRole("row").slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));

describe("chartScale", () => {
  it("always includes zero and puts larger values higher", () => {
    const positive = chartScale([50, 100], 200);
    expect([positive.min, positive.max, positive.y(0), positive.y(100), positive.y(50)]).toEqual([0, 100, 200, 0, 100]);
    const mixed = chartScale([-100, 300], 200);
    expect([mixed.min, mixed.max, mixed.y(300), mixed.y(0), mixed.y(-100)]).toEqual([-100, 300, 0, 150, 200]);
    const negative = chartScale([-100, -50], 200);
    expect([negative.max, negative.y(0), negative.y(-100)]).toEqual([0, 0, 200]);
  });

  it("puts zero at the bottom when there is nothing but zeros", () => {
    for (const values of [[0, 0], []]) {
      expect(chartScale(values, 200).y(0)).toBe(200);
    }
  });

  it("names months briefly", () => {
    expect(shortMonth("2026-01")).toBe("Jan 2026");
  });
});

describe("Chart", () => {
  const draw = (type: ChartSpec["type"], series: ChartSpec["show"], data: ChartData) =>
    render(<Chart title="My chart" type={type} show={series} points={data.points} />).container;

  it("draws bars from the zero line, negative ones below it", () => {
    const container = draw("bar", ["in", "net"], months([300, -100], [0, 100]));
    screen.getByRole("img", { name: "My chart" });
    const zero = attr(container.querySelector("line.zero")!, "y1");
    expect(zero).toBe(PLOT.top + 0.75 * PLOT.height);
    const bars = [...container.querySelectorAll("rect")];
    expect(bars.map((b) => b.getAttribute("class"))).toEqual(["series-in", "series-net", "series-in", "series-net"]);
    expect([attr(bars[0]!, "y"), attr(bars[0]!, "height")]).toEqual([PLOT.top, 0.75 * PLOT.height]);
    expect([attr(bars[1]!, "y"), attr(bars[1]!, "height")]).toEqual([zero, 0.25 * PLOT.height]);
    expect(attr(bars[2]!, "height")).toBe(0);
    const slot = PLOT.width / 2;
    expect(attr(bars[0]!, "x")).toBeCloseTo(PLOT.left + slot * 0.1);
    expect(attr(bars[1]!, "x")).toBeCloseTo(PLOT.left + slot * 0.5);
    expect(attr(bars[0]!, "width")).toBeCloseTo(slot * 0.4);
    expect(attr(bars[2]!, "x")).toBeCloseTo(PLOT.left + slot * 1.1);
  });

  it("draws a line and a dot per point, also for one month", () => {
    const two = draw("line", ["in", "out"], months([100, 0], [200, 100]));
    expect(two.querySelectorAll("polyline")).toHaveLength(2);
    expect(two.querySelectorAll("g.series-out circle")).toHaveLength(2);
    expect(two.querySelector("g.series-in polyline")!.getAttribute("points")!.trim().split(/\s+/)).toHaveLength(2);
    cleanup();
    const one = draw("line", ["net"], months([-50]));
    const dot = one.querySelector("g.series-net circle")!;
    expect([attr(dot, "cx"), attr(dot, "cy")]).toEqual([PLOT.left + PLOT.width / 2, PLOT.top + PLOT.height]);
    expect(one.querySelector("rect")).toBeNull();
  });

  it("labels the highest, a negative lowest and zero", () => {
    expect(texts(draw("bar", ["net"], months([500], [-200], [100])), "text.value-label").sort())
      .toEqual(["$0.00", "$5.00", "-$2.00"].sort());
    cleanup();
    expect(texts(draw("bar", ["out"], months([500], [100])), "text.value-label").sort()).toEqual(["$0.00", "$5.00"]);
  });

  it.each<[string, number[]]>([
    ["a small negative beside a large positive", [500000, -10000]],
    ["the review's case", [300000, -10000]],
    ["a small positive beside a large negative", [10000, -500000]],
    ["all negative, one near zero", [-2000, -500000]],
    ["all negative and close together", [-490000, -500000]],
    ["all negative over three close months", [-200000, -205000, -210000]],
    ["all negative and a cent apart", [-499999, -500000]],
  ])("keeps value labels apart and inside the drawing: %s", (_name, values) => {
    const container = draw("bar", ["net"], months(...values.map((value) => [value])));
    const labels = [...container.querySelectorAll("text.value-label")];
    const ys = labels.map((label) => attr(label, "y")).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) expect(ys[i]! - ys[i - 1]!).toBeGreaterThanOrEqual(14 - 1e-9);
    // Room for 12px text above the first label, and above the month labels below the last.
    expect(ys[0]).toBeGreaterThanOrEqual(10);
    expect(ys.at(-1)!).toBeLessThanOrEqual(HEIGHT - 8 - 12);
    const zero = labels.find((label) => label.textContent === "$0.00")!;
    expect(attr(zero, "y")).toBeCloseTo(attr(container.querySelector("line.zero")!, "y1"));
  });

  it("leaves room left of the plot for a label such as -$100,000,000.00", () => {
    // 16 characters of 12px text, plus the gap to the plot.
    expect(PLOT.left).toBeGreaterThanOrEqual(121);
    expect(PLOT.left + PLOT.width).toBeLessThanOrEqual(640);
  });

  it("labels every ceil(n / 6)th month below the plot", () => {
    const container = draw("bar", ["out"], months(...Array.from({ length: 12 }, () => [1])));
    expect(texts(container, "text.month-label")).toEqual(["Jan 2026", "Mar 2026", "May 2026", "Jul 2026", "Sep 2026", "Nov 2026"]);
    expect(attr(container.querySelector("text.month-label")!, "y")).toBe(HEIGHT - 8);
    cleanup();
    expect(texts(draw("bar", ["out"], months([1], [1])), "text.month-label")).toHaveLength(2);
  });

  it.each(["bar", "line"] as const)("draws all zeros in a %s chart without NaN", (type) => {
    const container = draw(type, ["in", "out"], months([0, 0], [0, 0]));
    expect(container.innerHTML).not.toContain("NaN");
    expect(texts(container, "text.value-label")).toEqual(["$0.00"]);
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });
});

describe("ChartsSection", () => {
  it("says how to get a first chart", () => {
    show([]);
    screen.getByRole("heading", { level: 2, name: "Charts" });
    screen.getByText('No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".');
  });

  it("writes the period and filters in the note", () => {
    expect(chartNote(chart({}, months([1], [2], [3])))).toBe("January 2026 to March 2026");
    expect(chartNote(chart({ category: "dining", merchant: "Cafe" }, months([1])))).toBe(
      "January 2026, Category: Dining, Merchant: Cafe",
    );
    expect(chartNote(chart({}, { months: null, points: [], rest: null }))).toBe("");
  });

  it("shows a month chart with its drawing, legend and numbers", () => {
    const { container } = show([chart({ show: ["in", "net"] }, months([100, -50], [123456, 0]))]);
    expect(container.querySelector("figure figcaption")!.textContent).toContain("Spending");
    screen.getByRole("img", { name: "Spending" });
    expect(container.querySelector(".table-scroll svg")).not.toBeNull();
    expect(texts(container, ".legend li")).toEqual(["Money in", "Net"]);
    expect(container.querySelector("details summary")!.textContent).toBe("Show the numbers");
    const table = screen.getByRole("table", { name: "Numbers for Spending", hidden: true });
    expect(texts(table, "thead th")).toEqual(["Month", "Money in", "Net"]);
    expect([...table.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent))).toEqual([
      ["January 2026", "$1.00", "-$0.50"],
      ["February 2026", "$1,234.56", "$0.00"],
    ]);
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("has no legend for one value", () => {
    const { container } = show([chart()]);
    expect(container.querySelector(".legend")).toBeNull();
  });

  it("shows category groups as a table with bars and the rest", () => {
    const data: ChartData = {
      months: { from: "2026-01", to: "2026-01" },
      points: [{ name: "card_payment", cents: [400] }, { name: null, cents: [100] }, { name: "Kids", cents: [-200] }],
      rest: { groups: 3, cents: 800 },
    };
    const { container } = show([chart({ groupBy: "category" }, data)]);
    expect(rows("Spending")).toEqual([
      ["Card payment", "", "$4.00"],
      ["Unlabeled", "", "$1.00"],
      ["Kids", "", "-$2.00"],
      ["All others (3)", "", "$8.00"],
    ]);
    const bars = [...container.querySelectorAll(".size-bar")];
    expect(bars.every((b) => b.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(bars.map((b) => attr(b.querySelector("rect")!, "width"))).toEqual([50, 12.5, 25, 100]);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("gives rows unique keys, also for names like the other rows", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const data: ChartData = {
      months: { from: "2026-01", to: "2026-01" },
      points: ["__rest__", "rest", "none", "No merchant", null].map((name) => ({ name, cents: [1] })),
      rest: { groups: 1, cents: 1 },
    };
    show([chart({ groupBy: "merchant" }, data)]);
    expect(rows("Spending")).toHaveLength(6);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it("names a missing merchant and handles all zero amounts", () => {
    const data: ChartData = { months: { from: "2026-01", to: "2026-01" }, points: [{ name: null, cents: [0] }], rest: null };
    const { container } = show([chart({ groupBy: "merchant" }, data)]);
    expect(rows("Spending")).toEqual([["No merchant", "", "$0.00"]]);
    expect(container.innerHTML).not.toContain("NaN");
    expect(screen.getByRole("columnheader", { name: "Merchant" })).toBeTruthy();
  });

  it.each(["month", "merchant"] as const)("says when there is nothing to show by %s", (groupBy) => {
    const { container } = show([chart({ groupBy }, { months: null, points: [], rest: null })]);
    screen.getByText("Nothing to show for this period.");
    expect(container.querySelector("svg, table")).toBeNull();
    screen.getByRole("button", { name: "Remove chart Spending" });
  });

  it("shows hostile titles and merchants as text", () => {
    const data: ChartData = { months: { from: "2026-01", to: "2026-01" }, points: [{ name: HOSTILE, cents: [1] }], rest: null };
    const { container } = show([
      chart({ title: HOSTILE, groupBy: "merchant", merchant: HOSTILE }, data),
      chart({ title: `${HOSTILE} 2` }, months([1]), "c2"),
    ]);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("table", { name: HOSTILE }).textContent).toContain(HOSTILE);
    screen.getByRole("img", { name: `${HOSTILE} 2` });
    expect(container.textContent).toContain(`Merchant: ${HOSTILE}`);
  });

  it("removes a chart, and does nothing while saving", () => {
    const { onChange } = show([chart()]);
    const button = screen.getByRole("button", { name: "Remove chart Spending" });
    expect(button.textContent).toBe("Remove");
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("button", { name: "Remove chart" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/remove", { chartId: "c1" });
    cleanup();
    const busy = show([chart()], true);
    fireEvent.click(screen.getByRole("button", { name: "Remove chart Spending" }));
    const waiting = screen.getByRole("button", { name: "Remove chart" });
    expect(waiting.getAttribute("aria-disabled")).toBe("true");
    expect((waiting as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(waiting);
    expect(busy.onChange).not.toHaveBeenCalled();
  });
});
