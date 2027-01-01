// @vitest-environment jsdom
// AC10: budgets and goals in the dashboard.
import type { Overview } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { TOOL_PHRASES } from "./ChatSection.tsx";
import { withIdleChat } from "./chat-stub.ts";
import { goalSummary, PlansSection } from "./PlansSection.tsx";

const TOKEN = "ab".repeat(32);
const HOSTILE = "<img src=x>";
const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";

type Props = Parameters<typeof PlansSection>[0];
const EMPTY: Props = {
  budgetProposals: [], goalProposals: [], budgets: [], goals: [], month: "2026-12", saving: false, onChange: () => {},
};
const budgetProposal = { id: "b1", category: "dining", limitCents: 45000, spentCents: 12000, currentLimitCents: 40000 };
const goalProposal = {
  id: "g1", name: "Vacation", targetCents: 500000, targetDate: "2027-06-01",
  current: { targetCents: 400000, targetDate: "2027-06-01" as string | null },
};

const onChange = vi.fn();
beforeEach(() => {
  onChange.mockReset();
});
beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const show = (props: Partial<Props>) => render(<PlansSection {...EMPTY} onChange={onChange} {...props} />);
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => fireEvent.click(button(name));
const input = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const items = () => screen.getAllByRole("listitem").map((li) => [...li.querySelectorAll("p")].map((p) => p.textContent));
const headings = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);

describe("goalSummary", () => {
  it("words the amount and date", () => {
    expect(goalSummary(500000, "2027-06-01")).toBe("$5,000.00 by Jun 1, 2027");
    expect(goalSummary(500000, null)).toBe("$5,000.00");
  });
});

describe("suggestions", () => {
  it("words each with its month, date and what it replaces", () => {
    show({ budgetProposals: [budgetProposal], goalProposals: [goalProposal] });
    expect(headings()).toEqual(["Suggested budgets and goals"]);
    expect(items()).toEqual([
      ["Spend at most $450.00 a month on Dining", "Spent $120.00 in December 2026.", "Replaces your current limit of $400.00."],
      ["Save $5,000.00 for Vacation by Jun 1, 2027", "Replaces your current goal of $4,000.00 by Jun 1, 2027."],
    ]);
  });

  it("leaves out the month, date and current plan when there are none", () => {
    show({
      month: null,
      budgetProposals: [{ ...budgetProposal, currentLimitCents: null }],
      goalProposals: [{ ...goalProposal, targetDate: null, current: null }],
    });
    expect(items()).toEqual([["Spend at most $450.00 a month on Dining"], ["Save $5,000.00 for Vacation"]]);
  });

  it("approves and rejects with the values shown", () => {
    show({ budgetProposals: [budgetProposal], goalProposals: [goalProposal] });
    click("Approve budget for Dining");
    click("Reject budget for Dining");
    click("Approve goal Vacation");
    click("Reject goal Vacation");
    expect(onChange.mock.calls).toEqual([
      ["/api/budgets/approve", { id: "b1", monthlyLimit: "450.00" }],
      ["/api/plans/reject", { id: "b1" }],
      ["/api/goals/approve", { id: "g1", targetAmount: "5,000.00", targetDate: "2027-06-01" }],
      ["/api/plans/reject", { id: "g1" }],
    ]);
    expect(button("Approve budget for Dining").textContent).toBe("Approve");
    expect(button("Edit budget for Dining").textContent).toBe("Edit");
    expect(button("Reject goal Vacation").textContent).toBe("Reject");
  });

  it("edits a budget, with focus moving in and back, and Cancel dropping the edits", () => {
    show({ budgetProposals: [budgetProposal] });
    expect(document.activeElement).toBe(document.body);
    click("Edit budget for Dining");
    expect(screen.queryByRole("button", { name: "Approve budget for Dining" })).toBeNull();
    expect(input("Monthly limit").value).toBe("450.00");
    expect(document.activeElement).toBe(input("Monthly limit"));
    type("Monthly limit", "999");
    click("Cancel");
    expect(screen.queryByLabelText("Monthly limit")).toBeNull();
    expect(document.activeElement).toBe(button("Edit budget for Dining"));
    click("Edit budget for Dining");
    expect(input("Monthly limit").value).toBe("450.00");
    type("Monthly limit", " $475 ");
    click("Approve with changes");
    expect(onChange.mock.calls).toEqual([["/api/budgets/approve", { id: "b1", monthlyLimit: "$475" }]]);
    expect(input("Monthly limit").value).toBe(" $475 ");
  });

  it("edits a goal, an emptied date meaning none", () => {
    show({ goalProposals: [goalProposal] });
    click("Edit goal Vacation");
    expect(input("Target amount").value).toBe("5,000.00");
    expect(input("Target date (optional)").type).toBe("date");
    expect(input("Target date (optional)").value).toBe("2027-06-01");
    expect(document.activeElement).toBe(input("Target amount"));
    type("Target amount", "6000");
    type("Target date (optional)", "2027-07-02");
    click("Approve with changes");
    type("Target date (optional)", "");
    click("Approve with changes");
    expect(onChange.mock.calls.map((c) => c[1])).toEqual([
      { id: "g1", targetAmount: "6000", targetDate: "2027-07-02" },
      { id: "g1", targetAmount: "6000", targetDate: null },
    ]);
    click("Cancel");
    expect(document.activeElement).toBe(button("Edit goal Vacation"));
  });

  it.each([
    ["budget", "Edit budget for Dining", "Monthly limit"],
    ["goal", "Edit goal Vacation", "Target amount"],
  ])("sends nothing for a bad %s amount and says why at the field", (_kind, edit, label) => {
    show(edit.includes("budget") ? { budgetProposals: [budgetProposal] } : { goalProposals: [goalProposal] });
    click(edit);
    expect(screen.queryByRole("alert")).toBeNull();
    for (const bad of ["", "0", "1.234", "-5"]) {
      type(label, bad);
      click("Approve with changes");
      const alert = screen.getByRole("alert");
      expect(alert.textContent).toBe(BAD_AMOUNT);
      expect(input(label).getAttribute("aria-invalid")).toBe("true");
      expect(input(label).getAttribute("aria-describedby")).toBe(alert.id);
      expect(alert.id).not.toBe("");
    }
    expect(onChange).not.toHaveBeenCalled();
    type(label, "5");
    click("Approve with changes");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input(label).getAttribute("aria-invalid")).not.toBe("true");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  // A browser gives value "" and validity.badInput for a half-typed or impossible date; jsdom can't.
  it("sends nothing for an incomplete date and says why at the date field", () => {
    const message = "Enter a full date, or clear the field for no date.";
    show({ goalProposals: [goalProposal] });
    click("Edit goal Vacation");
    const date = input("Target date (optional)");
    let badInput = true;
    Object.defineProperty(date, "validity", { configurable: true, get: () => ({ badInput }) });
    type("Target date (optional)", "");
    click("Approve with changes");
    expect(onChange).not.toHaveBeenCalled();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(message);
    expect(alert.id).not.toBe("");
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(date.getAttribute("aria-describedby")).toBe(alert.id);
    expect(input("Target amount").getAttribute("aria-invalid")).not.toBe("true");

    type("Target amount", "0");
    click("Approve with changes");
    expect(screen.getAllByRole("alert").map((a) => a.textContent).sort()).toEqual([BAD_AMOUNT, message].sort());

    click("Cancel");
    click("Edit goal Vacation");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input("Target date (optional)").getAttribute("aria-invalid")).not.toBe("true");

    const again = input("Target date (optional)");
    Object.defineProperty(again, "validity", { configurable: true, get: () => ({ badInput }) });
    type("Target date (optional)", "");
    click("Approve with changes");
    badInput = false;
    click("Approve with changes");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(again.getAttribute("aria-invalid")).not.toBe("true");
    expect(onChange.mock.calls).toEqual([["/api/goals/approve", { id: "g1", targetAmount: "5,000.00", targetDate: null }]]);
  });

  it("blocks every click and submit while saving", () => {
    const view = show({ budgetProposals: [budgetProposal], goalProposals: [goalProposal] });
    click("Edit budget for Dining");
    view.rerender(
      <PlansSection {...EMPTY} onChange={onChange} saving budgetProposals={[budgetProposal]} goalProposals={[goalProposal]}
        budgets={[{ category: "travel", limitCents: 1, spentCents: 0 }]} goals={[{ name: "Car", targetCents: 1, targetDate: null }]} />,
    );
    const all = screen.getAllByRole("button");
    expect(all.length).toBe(7);
    for (const each of all) {
      expect(each.getAttribute("aria-disabled")).toBe("true");
      expect(each.hasAttribute("disabled")).toBe(false);
      fireEvent.click(each);
    }
    fireEvent.submit(input("Monthly limit").closest("form")!);
    expect(onChange).not.toHaveBeenCalled();
    expect(input("Monthly limit")).toBeTruthy();
  });
});

describe("approved plans", () => {
  it("shows budgets in a table with what is left or over, and removes", () => {
    show({
      budgets: [
        { category: "dining", limitCents: 40000, spentCents: 12000 },
        { category: "card_stuff", limitCents: 1000, spentCents: 3000 },
      ],
    });
    expect(headings()).toEqual(["Your budgets"]);
    const table = screen.getByRole("table", { name: "Your budgets" });
    const rows = within(table).getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
    expect(rows).toEqual([
      ["Category", "Monthly limit", "Spent", "Left", "Remove"],
      ["Dining", "$400.00", "$120.00", "$280.00", "Remove"],
      ["card_stuff", "$10.00", "$30.00", "$20.00 over", "Remove"],
    ]);
    expect(screen.getByText("Spent and left are for December 2026.")).toBeTruthy();
    click("Remove budget for Dining");
    expect(onChange.mock.calls).toEqual([["/api/budgets/remove", { category: "dining" }]]);
  });

  it("shows goals, a hostile name as text, and removes", () => {
    const view = show({
      goals: [
        { name: HOSTILE, targetCents: 100, targetDate: null },
        { name: "Vacation", targetCents: 500000, targetDate: "2027-06-01" },
      ],
    });
    expect(headings()).toEqual(["Your goals"]);
    const list = screen.getAllByRole("listitem");
    expect(list[0]!.textContent).toContain(HOSTILE);
    expect(list[0]!.textContent).not.toContain("by ");
    expect(list[1]!.textContent).toContain("$5,000.00");
    expect(list[1]!.textContent).toContain("by Jun 1, 2027");
    expect(view.container.querySelector("img")).toBeNull();
    click(`Remove goal ${HOSTILE}`);
    expect(onChange.mock.calls).toEqual([["/api/goals/remove", { name: HOSTILE }]]);
  });

  it("shows a hostile suggested name as text too", () => {
    const view = show({ goalProposals: [{ ...goalProposal, name: HOSTILE }] });
    expect(items()[0]![0]).toContain(`for ${HOSTILE}`);
    expect(view.container.querySelector("img")).toBeNull();
  });

  it("shows nothing when all four lists are empty", () => {
    expect(show({}).container.innerHTML).toBe("");
  });
});

describe("chat phrases", () => {
  it("names the plan tools", () => {
    expect([TOOL_PHRASES.get_plans, TOOL_PHRASES.propose_budget, TOOL_PHRASES.propose_goal]).toEqual([
      "Looked at your budgets and goals", "Suggested a budget", "Suggested a goal",
    ]);
    // The section itself must render for the dashboard to show these plans.
    expect(show({ goals: [{ name: "A", targetCents: 1, targetDate: null }] }).container.innerHTML).not.toBe("");
  });
});

describe("in the dashboard", () => {
  const overview = (revision: number, fields: Partial<Overview> = {}): Overview => ({
    dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", revision, charts: [],
    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
    transactions: [], categories: [], cashFlow: [{ month: "2026-12", inCents: 0, outCents: 100, netCents: -100 }], spending: [],
    rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [budgetProposal], goalProposals: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] }, ...fields,
  });
  let current: Overview;
  let posted: () => Response;
  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
  const json = (value: unknown) => new Response(JSON.stringify(value));
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  async function open() {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 12));
    current = overview(1);
    posted = () => json(current);
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => {
      if (init.method === "POST") return posted();
      return url === "/api/revision" ? json({ revision: current.revision }) : json(current);
    });
    vi.stubGlobal("fetch", withIdleChat(fetchMock));
    window.history.replaceState(null, "", "/analysis");
    render(<App token={TOKEN} />);
    await wait(0);
  }

  it("sits between the metrics and the rules", async () => {
    await open();
    current = overview(2, { rules: [{ merchant: "Shop", category: "fees", matching: 1 }] });
    await wait(2100);
    const all = headings();
    const at = all.indexOf("Suggested budgets and goals");
    expect(all[at - 1]).toBe("Your metrics");
    expect(all[at + 1]).toBe("Your rules");
    expect(screen.getByText("Spent $120.00 in December 2026.")).toBeTruthy();
  });

  it("keeps typed text through a server error and a live update, until the suggestion is gone", async () => {
    await open();
    posted = () => new Response("The target date must be in the future.", { status: 400 });
    click("Edit budget for Dining");
    type("Monthly limit", "475");
    click("Approve with changes");
    await wait(0);
    expect(input("Monthly limit").value).toBe("475");
    current = overview(2, {
      budgetProposals: [{ ...budgetProposal, spentCents: 13000 }],
      budgets: [{ category: "travel", limitCents: 100, spentCents: 0 }],
    });
    await wait(2100);
    expect(screen.getByText("Spent $130.00 in December 2026.")).toBeTruthy();
    expect(input("Monthly limit").value).toBe("475");
    current = overview(3, { budgetProposals: [] });
    await wait(2100);
    expect(screen.queryByLabelText("Monthly limit")).toBeNull();
    expect(headings()).not.toContain("Suggested budgets and goals");
  });

  it("posts the approval to the server", async () => {
    await open();
    click("Approve budget for Dining");
    await wait(0);
    const [url, init] = fetchMock.mock.calls.find(([, i]) => i.method === "POST")!;
    expect([url, JSON.parse(String(init.body))]).toEqual(["/api/budgets/approve", { id: "b1", monthlyLimit: "450.00" }]);
  });
});
