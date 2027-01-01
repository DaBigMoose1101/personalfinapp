// @vitest-environment jsdom
// 025 AC6 to AC11 and AC13: the chart form, its preview, and removing a chart.
import type { ChartData } from "@finapp/shared/charts";
import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
import type { Account, ChartSpec } from "@finapp/shared/schemas";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BAD_MERCHANT, BAD_MONTHS, BAD_TITLE, DUPLICATE_CHART, NEW_CHART, type ChartDraft } from "./chart-form.ts";
import { ChartFields, ChartForm, ChartPreview, type ChartFormProps } from "./ChartForm.tsx";
import { ChartBody, ChartFigure, ChartRemove, ChartsSection } from "./ChartsSection.tsx";

afterEach(cleanup);

const HOSTILE = "<img src=x>";
const accounts: Account[] = [
  { id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 0, creditLimitCents: null },
];
const tx = (id: string, date: string, amountCents: number, merchant: string, category: string | null): OverviewTransaction => ({
  id, accountId: "a1", date, amountCents, description: merchant, merchant, pending: false, pendingTransactionId: null, category, receipt: null,
});
const transactions = [
  tx("t1", "2026-01-05", -1500, "Cafe", "dining"),
  tx("t2", "2026-01-09", 90000, "Employer", "income"),
  tx("t3", "2026-02-05", -2500, "Cafe", "dining"),
  tx("t4", "2026-02-07", -700, "Grocer", "groceries"),
];
const data: ChartData = { months: { from: "2026-01", to: "2026-02" }, points: [{ name: "2026-01", cents: [100] }, { name: "2026-02", cents: [200] }], rest: null };
const spec = (over: Partial<ChartSpec> = {}): ChartSpec => ({ title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12, ...over });
const chart = (over: Partial<ChartSpec> = {}, id = "c1"): OverviewChart => ({ id, spec: spec(over), data });
const twenty = Array.from({ length: 20 }, (_, i) => chart({ title: `C${String(i).padStart(2, "0")}` }, `c${i}`));

const field = <T extends HTMLElement = HTMLInputElement>(label: string) => screen.getByLabelText(label) as T;
const set = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const options = (label: string) => [...field<HTMLSelectElement>(label).options].map((o) => o.textContent);
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const preview = () => screen.getByRole("group", { name: "Preview" });
const alerts = () => screen.queryAllByRole("alert").map((a) => a.textContent);
const focused = () => document.activeElement;

function form(over: Partial<ChartFormProps> = {}) {
  const props: ChartFormProps = {
    start: NEW_CHART, charts: [], accounts, transactions, categories: ["Kids"], saving: false,
    onChange: vi.fn(), onClose: vi.fn(), ...over,
  };
  const view = render(<ChartForm {...props} />);
  return {
    props,
    view,
    onChange: props.onChange as ReturnType<typeof vi.fn>,
    onClose: props.onClose as ReturnType<typeof vi.fn>,
    update: (next: Partial<ChartFormProps>) => view.rerender(<ChartForm {...props} {...next} />),
  };
}

const sectionProps = { accounts, transactions, categories: ["Kids"] };
function section(charts: OverviewChart[], saving = false) {
  const onChange = vi.fn();
  const element = (list: OverviewChart[], busy = saving) => (
    <ChartsSection {...sectionProps} charts={list} saving={busy} onChange={onChange} />
  );
  const view = render(element(charts));
  return { onChange, view, update: (list: OverviewChart[], busy?: boolean) => view.rerender(element(list, busy)) };
}
const heading = () => screen.getByRole("heading", { level: 2, name: "Charts" });

describe("chart-preview", () => {
  const draft = (over: Partial<ChartDraft> = {}): ChartDraft => ({ ...NEW_CHART, ...over });
  const show = (d: ChartDraft) => render(<ChartPreview draft={d} accounts={accounts} transactions={transactions} />);

  it("draws an untitled month chart with its note and numbers", () => {
    show(draft());
    expect(preview().querySelector("strong")!.textContent).toBe("Untitled chart");
    expect(preview().textContent).toContain("January 2026 to February 2026");
    within(preview()).getByRole("img", { name: "Preview" });
    const table = within(preview()).getByRole("table", { name: "Numbers for Preview", hidden: true });
    expect([...table.querySelectorAll("tbody td")].map((c) => c.textContent)).toEqual(["$15.00", "$32.00"]);
  });

  it("lists groups with the filters in the note, and shows the trimmed title", () => {
    show(draft({ title: "  By shop ", groupBy: "merchant", category: "dining", months: "1" }));
    expect(preview().querySelector("strong")!.textContent).toBe("By shop");
    expect(preview().textContent).toContain("February 2026, Category: Dining");
    const table = within(preview()).getByRole("table", { name: "Preview" });
    expect([...table.querySelectorAll("tbody tr")].map((r) => r.textContent)).toEqual(["Cafe$25.00"]);
  });

  it("asks for months when they are bad", () => {
    show(draft({ title: "T", months: "99" }));
    within(preview()).getByText("Enter a number of months from 1 to 36 to see the preview.");
    expect(preview().querySelector("svg, table")).toBeNull();
    expect(preview().querySelector("strong")!.textContent).toBe("T");
  });

  it("shows hostile text as text", () => {
    const hostile = [tx("h", "2026-01-01", -5, HOSTILE, null)];
    const { container } = render(
      <ChartPreview draft={draft({ title: HOSTILE, groupBy: "merchant", merchant: HOSTILE })} accounts={accounts} transactions={hostile} />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(preview().textContent).toContain(`Merchant: ${HOSTILE}`);
  });
});

describe("chart-fields", () => {
  const draft: ChartDraft = { ...NEW_CHART, show: ["net", "in"] };
  const fields = (over: Partial<Parameters<typeof ChartFields>[0]> = {}) => {
    const onDraft = vi.fn();
    const view = render(
      <ChartFields draft={draft} problems={{}} id="x" categories={["Kids"]} merchants={["Cafe"]}
        titleRef={createRef<HTMLInputElement>()} onDraft={onDraft} {...over} />,
    );
    return { onDraft, view };
  };

  it("has the controls in order", () => {
    const { view } = fields();
    expect([...view.container.querySelectorAll("label")].map((l) => l.firstChild!.textContent!.trim())).toEqual(
      ["Title", "Group by", "Type", "Show", "Months", "Category", "Merchant"],
    );
    expect(options("Group by")).toEqual(["Month", "Category", "Merchant"]);
    expect(options("Type")).toEqual(["Bar", "Line"]);
    expect(options("Show")).toEqual([
      "Money in", "Money out", "Net", "Money in and out", "Money in and net", "Money out and net", "Money in, out and net",
    ]);
    expect(field<HTMLSelectElement>("Show").value).toBe("in,net");
    expect(field("Months").getAttribute("inputmode")).toBe("numeric");
    expect(options("Category")).toEqual([
      "All", "Income", "Housing", "Utilities", "Insurance", "Subscriptions", "Groceries", "Dining", "Transport",
      "Shopping", "Health", "Entertainment", "Travel", "Fees", "Interest", "Other", "Kids",
    ]);
    expect(options("Merchant")).toEqual(["All", "Cafe"]);
    expect(alerts()).toEqual([]);
    expect(field("Title").getAttribute("aria-invalid")).toBeNull();
  });

  it("reports changes as new drafts", () => {
    const { onDraft } = fields();
    set("Title", "A");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, title: "A" });
    set("Show", "out,net");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, show: ["out", "net"] });
    set("Type", "line");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, type: "line" });
    set("Group by", "category");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, groupBy: "category", show: ["out"] });
    set("Months", "6");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, months: "6" });
    set("Category", "Kids");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, category: "Kids" });
    set("Merchant", "Cafe");
    expect(onDraft).toHaveBeenLastCalledWith({ ...draft, merchant: "Cafe" });
  });

  it("keeps a merchant without transactions as a choice", () => {
    fields({ draft: { ...draft, merchant: HOSTILE } });
    expect(options("Merchant")).toEqual(["All", "Cafe", `${HOSTILE} (no transactions)`]);
    expect(field<HTMLSelectElement>("Merchant").value).toBe(HOSTILE);
    expect(document.querySelector("img")).toBeNull();
  });

  it("ties each problem to its control", () => {
    fields({ problems: { title: BAD_TITLE, months: BAD_MONTHS, merchant: BAD_MERCHANT, duplicate: DUPLICATE_CHART } });
    expect(alerts()).toEqual([BAD_TITLE, BAD_MONTHS, BAD_MERCHANT, DUPLICATE_CHART]);
    for (const [label, message] of [["Title", BAD_TITLE], ["Months", BAD_MONTHS], ["Merchant", BAD_MERCHANT]] as const) {
      const control = screen.getByRole(label === "Merchant" ? "combobox" : "textbox", { name: label });
      expect(control.getAttribute("aria-invalid")).toBe("true");
      expect(document.getElementById(control.getAttribute("aria-describedby")!)!.textContent).toBe(message);
    }
  });
});

describe("chart-form", () => {
  it("is named, focuses the title and shows a preview", () => {
    form();
    screen.getByRole("form", { name: "New chart" });
    expect(focused()).toBe(field("Title"));
    expect(button("Add chart").getAttribute("type")).toBe("submit");
    expect(preview().closest("form")).toBeNull();
  });

  it("is named with the saved title when editing, and keeps that name", () => {
    form({ chartId: "c1", charts: [chart()], start: { ...NEW_CHART, title: "Spending" } });
    set("Title", "Other");
    screen.getByRole("form", { name: "Edit chart Spending" });
    button("Save chart");
  });

  it("offers only what the grouping allows (AC6)", () => {
    form();
    set("Group by", "category");
    expect([options("Type"), options("Show")]).toEqual([["Bar"], ["Money out"]]);
    set("Group by", "merchant");
    expect([options("Type"), options("Show")]).toEqual([["Bar"], ["Money in", "Money out"]]);
    set("Group by", "month");
    expect(options("Type")).toEqual(["Bar", "Line"]);
    expect(options("Show")).toHaveLength(7);
  });

  it("changes the preview with each field without any request (AC7)", () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const { onChange } = form();
    const seen = new Set([preview().innerHTML]);
    for (const [label, value] of [["Title", "T"], ["Type", "line"], ["Show", "in,out"], ["Months", "1"], ["Category", "dining"], ["Merchant", "Grocer"], ["Group by", "merchant"]] as const) {
      set(label, value);
      expect([label, seen.has(preview().innerHTML)]).toEqual([label, false]);
      seen.add(preview().innerHTML);
    }
    set("Months", "");
    within(preview()).getByText("Enter a number of months from 1 to 36 to see the preview.");
    expect(fetched).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("adds exactly the spec (AC8)", () => {
    const { onChange, onClose } = form();
    set("Title", "  Mine ");
    set("Months", " 6 ");
    click("Add chart");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/save", { title: "Mine", type: "bar", show: ["out"], groupBy: "month", months: 6 });
    expect(Object.keys(onChange.mock.calls[0]![1])).not.toContain("chartId");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("edits with chartId and keeps the order of show (AC8)", () => {
    const saved = chart({ show: ["net", "in"] });
    const { onChange } = form({ chartId: "c1", charts: [saved], start: { ...NEW_CHART, title: "Spending", show: ["net", "in"] } });
    set("Title", "Renamed");
    click("Save chart");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/save", {
      title: "Renamed", type: "bar", show: ["net", "in"], groupBy: "month", months: 12, chartId: "c1",
    });
  });

  it("closes an unchanged edit without sending", () => {
    const { onChange, onClose, update } = form({ chartId: "c1", charts: [chart()], start: { ...NEW_CHART, title: "Spending" } });
    set("Months", " 12 ");
    update({ start: { ...NEW_CHART, title: "Agent renamed" }, charts: [chart({ title: "Agent renamed" })] });
    expect(field("Title").value).toBe("Spending");
    click("Save chart");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("sends nothing for bad input, and shows why", () => {
    const { onChange, onClose } = form();
    set("Months", "0");
    click("Add chart");
    expect(alerts()).toEqual([BAD_TITLE, BAD_MONTHS]);
    expect(field("Title").getAttribute("aria-invalid")).toBe("true");
    set("Title", "Mine");
    expect(alerts()).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("refuses a merchant without transactions", () => {
    const { onChange } = form({ chartId: "c1", charts: [chart({ merchant: "Gone" })], start: { ...NEW_CHART, title: "Spending", merchant: "Gone" } });
    set("Title", "Renamed");
    click("Save chart");
    expect(alerts()).toEqual([BAD_MERCHANT]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses an exact copy when adding", () => {
    const { onChange } = form({ charts: [chart()] });
    set("Title", "Spending");
    click("Add chart");
    expect(alerts()).toEqual([DUPLICATE_CHART]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("cancels without sending", () => {
    const { onChange, onClose } = form();
    set("Title", "Mine");
    click("Cancel");
    expect(onClose).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does nothing on submit while saving", () => {
    const { onChange } = form({ saving: true });
    set("Title", "Mine");
    expect(button("Add chart").getAttribute("aria-disabled")).toBe("true");
    expect((button("Add chart") as HTMLButtonElement).disabled).toBe(false);
    click("Add chart");
    fireEvent.submit(screen.getByRole("form", { name: "New chart" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(alerts()).toEqual([]);
  });

  it("closes only once the saved chart arrives (AC9)", () => {
    const { onClose, update } = form();
    set("Title", "Mine");
    click("Add chart");
    update({ saving: true });
    update({ saving: false, charts: [] });
    update({ charts: [chart({ title: "Agent's" }, "c2")] });
    expect(onClose).not.toHaveBeenCalled();
    expect(field("Title").value).toBe("Mine");
    update({ charts: [chart({ title: "Agent's" }, "c2"), chart({ title: "Mine" }, "c3")] });
    expect(onClose).toHaveBeenCalled();
  });

  it("waits for the edited chart itself", () => {
    const start = { ...NEW_CHART, title: "Spending" };
    const { onClose, update } = form({ chartId: "c1", charts: [chart()], start });
    set("Title", "Mine");
    click("Save chart");
    update({ charts: [chart(), chart({ title: "Mine" }, "c2")] });
    expect(onClose).not.toHaveBeenCalled();
    update({ charts: [chart({ title: "Mine" }), chart({ title: "Mine" }, "c2")] });
    expect(onClose).toHaveBeenCalled();
  });

  it("does not close before it is submitted", () => {
    const { onClose, update } = form();
    set("Title", "Spending");
    update({ charts: [chart()] });
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("chart-body", () => {
  it("draws a month chart with a legend for several values", () => {
    const two: ChartData = { ...data, points: [{ name: "2026-01", cents: [1, 2] }] };
    const { container } = render(<ChartBody spec={spec({ show: ["in", "out"] })} data={two} />);
    screen.getByRole("img", { name: "Spending" });
    expect([...container.querySelectorAll(".legend li")].map((l) => l.textContent)).toEqual(["Money in", "Money out"]);
    screen.getByRole("table", { name: "Numbers for Spending", hidden: true });
    expect(container.querySelector("figure, button")).toBeNull();
  });

  it("lists groups, or says there is nothing", () => {
    render(<ChartBody spec={spec({ groupBy: "merchant" })} data={{ ...data, points: [{ name: "Cafe", cents: [5] }] }} />);
    screen.getByRole("table", { name: "Spending" });
    cleanup();
    render(<ChartBody spec={spec()} data={{ months: null, points: [], rest: null }} />);
    screen.getByText("Nothing to show for this period.");
  });
});

describe("chart-remove", () => {
  const remove = (saving = false) => {
    const onRemove = vi.fn();
    const view = render(<ChartRemove title="Spending" saving={saving} onRemove={onRemove} />);
    return { onRemove, view };
  };

  it("asks first, and focuses Keep it (AC11)", () => {
    const confirm = vi.spyOn(window, "confirm");
    const { onRemove } = remove();
    expect(focused()).toBe(document.body);
    click("Remove chart Spending");
    const group = screen.getByRole("group", { name: "Remove chart Spending?" });
    within(group).getByText("This deletes the chart. Your transactions stay.");
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Remove chart", "Keep it"]);
    expect(focused()).toBe(button("Keep it"));
    expect(onRemove).not.toHaveBeenCalled();
    click("Keep it");
    expect(screen.queryByRole("group")).toBeNull();
    expect(focused()).toBe(button("Remove chart Spending"));
    expect(onRemove).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("removes once", () => {
    const { onRemove } = remove();
    click("Remove chart Spending");
    click("Remove chart");
    expect(onRemove).toHaveBeenCalledOnce();
    expect(screen.queryByRole("group")).toBeNull();
  });

  it("opens but does not remove while saving", () => {
    const { onRemove } = remove(true);
    click("Remove chart Spending");
    expect(button("Remove chart").getAttribute("aria-disabled")).toBe("true");
    expect((button("Remove chart") as HTMLButtonElement).disabled).toBe(false);
    click("Remove chart");
    expect(onRemove).not.toHaveBeenCalled();
    screen.getByRole("group", { name: "Remove chart Spending?" });
  });
});

describe("chart-figure", () => {
  const figure = (c: OverviewChart) => {
    const onChange = vi.fn();
    const onRemoved = vi.fn();
    const view = render(<ChartFigure {...sectionProps} charts={[c]} chart={c} saving={false} onChange={onChange} onRemoved={onRemoved} />);
    return { onChange, onRemoved, view };
  };

  it("shows the title, note, drawing and two buttons", () => {
    const { view } = figure(chart());
    expect(view.container.querySelector("figure figcaption strong")!.textContent).toBe("Spending");
    expect(view.container.querySelector("figcaption")!.textContent).toContain("January 2026 to February 2026");
    screen.getByRole("img", { name: "Spending" });
    expect(button("Edit chart Spending").textContent).toBe("Edit");
    button("Remove chart Spending");
    expect(focused()).toBe(document.body);
  });

  it("swaps everything for the form while editing, and returns focus", () => {
    const { view, onChange } = figure(chart());
    click("Edit chart Spending");
    const card = view.container.querySelector("figure")!;
    expect(card.querySelector("figcaption")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove chart Spending" })).toBeNull();
    screen.getByRole("form", { name: "Edit chart Spending" });
    expect(field("Title").value).toBe("Spending");
    click("Cancel");
    expect(screen.queryByRole("form")).toBeNull();
    expect(focused()).toBe(button("Edit chart Spending"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("removes after confirming and tells its section", () => {
    const { onChange, onRemoved } = figure(chart());
    click("Remove chart Spending");
    expect(onChange).not.toHaveBeenCalled();
    click("Remove chart");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/remove", { chartId: "c1" });
    expect(onRemoved).toHaveBeenCalledOnce();
  });
});

describe("charts-section", () => {
  it("opens the add form in place of the button and returns focus (AC11)", () => {
    const { onChange } = section([]);
    screen.getByText('No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".');
    expect(focused()).toBe(document.body);
    click("Add a chart");
    screen.getByRole("form", { name: "New chart" });
    expect(screen.queryByRole("button", { name: "Add a chart" })).toBeNull();
    expect(focused()).toBe(field("Title"));
    click("Cancel");
    expect(focused()).toBe(button("Add a chart"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("closes the add form when the chart arrives", () => {
    const { update } = section([]);
    click("Add a chart");
    set("Title", "Mine");
    click("Add chart");
    update([], true);
    screen.getByRole("form", { name: "New chart" });
    update([chart({ title: "Mine" })], false);
    expect(screen.queryByRole("form")).toBeNull();
    expect(focused()).toBe(button("Add a chart"));
    screen.getByRole("button", { name: "Edit chart Mine" });
  });

  it("focuses the heading when the limit was reached by adding", () => {
    const { update } = section(twenty.slice(0, 19));
    click("Add a chart");
    set("Title", "C19");
    click("Add chart");
    update(twenty);
    expect(screen.queryByRole("form")).toBeNull();
    expect(heading().getAttribute("tabindex")).toBe("-1");
    expect(focused()).toBe(heading());
  });

  it("says the limit at 20 charts, and editing still works (AC10)", () => {
    section(twenty);
    screen.getByText("You have 20 charts, the most allowed. Remove one to add another.");
    expect(screen.queryByRole("button", { name: "Add a chart" })).toBeNull();
    click("Edit chart C03");
    screen.getByRole("form", { name: "Edit chart C03" });
  });

  it("keeps several forms open through live updates, with their text", () => {
    const list = [chart(), chart({ title: "Other" }, "c2")];
    const { update } = section(list);
    click("Edit chart Spending");
    click("Edit chart Other");
    expect(screen.getAllByRole("form")).toHaveLength(2);
    fireEvent.change(screen.getAllByLabelText("Title")[0]!, { target: { value: "Typed" } });
    update([chart({ title: "Agent" }), chart({ title: "Other" }, "c2")]);
    expect((screen.getAllByLabelText("Title")[0] as HTMLInputElement).value).toBe("Typed");
    update([chart({ title: "Other" }, "c2")]);
    expect(screen.getAllByRole("form")).toHaveLength(1);
  });

  it("focuses the heading after removing", () => {
    const { onChange, update } = section([chart()]);
    click("Remove chart Spending");
    act(() => click("Remove chart"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("/api/charts/remove", { chartId: "c1" });
    expect(focused()).toBe(heading());
    update([]);
    expect(focused()).toBe(heading());
  });
});
