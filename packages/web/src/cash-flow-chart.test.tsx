// @vitest-environment jsdom
// 025 AC12: the adjustable money in and out chart.
import type { MonthlyCashFlow } from "@finapp/shared/cash-flow";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CashFlowChart, cashFlowPoints, CashFlowSection } from "./CashFlowSection.tsx";

afterEach(cleanup);

// Newest first, as the overview has it: 2026-03 back to 2025-01.
const flow: MonthlyCashFlow[] = Array.from({ length: 15 }, (_, i) => {
  const index = 14 - i;
  const month = `${2025 + Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  return { month, inCents: 1000 + index, outCents: 400, netCents: 600 + index };
});
const select = (label: string) => screen.getByLabelText(label) as HTMLSelectElement;
const set = (label: string, value: string) => fireEvent.change(select(label), { target: { value } });
const bars = () => [...screen.getByRole("img", { name: "Chart of money in and out" }).querySelectorAll("rect")];
const legend = () => [...document.querySelectorAll(".legend li")].map((l) => l.textContent);

describe("cash-flow-points", () => {
  it("takes the newest months, oldest first", () => {
    const copy = structuredClone(flow);
    expect(cashFlowPoints(flow, 2, ["in", "out"])).toEqual([
      { name: "2026-02", cents: [1013, 400] },
      { name: "2026-03", cents: [1014, 400] },
    ]);
    expect(cashFlowPoints(flow, null, ["net"])).toHaveLength(15);
    expect(cashFlowPoints(flow, null, ["net"])[0]).toEqual({ name: "2025-01", cents: [600] });
    expect(cashFlowPoints(flow, 24, ["out"])).toHaveLength(15);
    expect(cashFlowPoints([], 12, ["out"])).toEqual([]);
    expect(flow).toEqual(copy);
  });
});

describe("cash-flow-chart", () => {
  it("starts with 12 months of money in and out", () => {
    render(<CashFlowChart cashFlow={flow} />);
    expect([...select("Period").options].map((o) => o.textContent)).toEqual(
      ["Newest 3 months", "Newest 6 months", "Newest 12 months", "Newest 24 months", "All months"],
    );
    expect(select("Period").value).toBe("12");
    expect(select("Show").options).toHaveLength(7);
    expect(select("Show").value).toBe("in,out");
    screen.getByText("April 2025 to March 2026");
    expect(bars()).toHaveLength(24);
    expect(legend()).toEqual(["Money in", "Money out"]);
    expect(document.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("follows both selects", () => {
    render(<CashFlowChart cashFlow={flow} />);
    set("Period", "3");
    screen.getByText("January 2026 to March 2026");
    expect(bars()).toHaveLength(6);
    set("Show", "net");
    expect(bars().map((b) => b.getAttribute("class"))).toEqual(["series-net", "series-net", "series-net"]);
    expect(legend()).toEqual([]);
    set("Period", "all");
    screen.getByText("January 2025 to March 2026");
    expect(bars()).toHaveLength(15);
  });

  it("names a single month once", () => {
    render(<CashFlowChart cashFlow={flow.slice(0, 1)} />);
    screen.getByText("March 2026");
  });
});

describe("the money in and out section", () => {
  it("has the chart above the unchanged table, only with cash flow", () => {
    const view = render(<CashFlowSection cashFlow={flow} />);
    const chart = screen.getByRole("img", { name: "Chart of money in and out" });
    const table = screen.getByRole("table", { name: "Money in and out" });
    expect(chart.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(table.querySelectorAll("tbody tr")).toHaveLength(15);
    view.unmount();
    render(<CashFlowSection cashFlow={[]} />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    screen.getByRole("table", { name: "Money in and out" });
  });
});
