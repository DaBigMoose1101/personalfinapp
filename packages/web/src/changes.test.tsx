// @vitest-environment jsdom
// AC11: changing categories and rules from the dashboard.
import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { postChange } from "./load.ts";
import { RulesSection } from "./RulesSection.tsx";
import { SaveStatus } from "./SaveStatus.tsx";
import { SpendingSection } from "./SpendingSection.tsx";
import { withIdleChat } from "./chat-stub.ts";

const TOKEN = "ab".repeat(32);
const NOT_RUNNING = "The app isn't running. Start it with npm start.";
const HOSTILE = "<img src=x>";

const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
  id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100, description: `BANK ${n}`,
  merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, receipt: null, category: "dining", ...fields,
});
const spent = (month: string, total: string, category: "dining" | "travel" | null) => ({
  month, total, groups: [{ category, amount: total, share: "100.0%", count: 1 }],
});

const BEFORE: Overview = {
  dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", revision: 1,
  charts: [],
  accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
  transactions: [tx(1), tx(2, { category: null, merchant: null, description: "" })],
  categories: [],
  cashFlow: [{ month: "2026-12", inCents: 0, outCents: 200, netCents: -200 }],
  spending: [spent("2026-12", "$2.00", "dining"), spent("2026-11", "$7.00", null), { month: "2026-10", total: "$0.00", groups: [] }],
  rules: [{ merchant: "Old Shop", category: "fees", matching: 1 }],
  ruleProposals: [{ id: "p1", merchant: HOSTILE, category: "card_payment", matching: 2, changing: 1 }],
  budgets: [], goals: [], budgetProposals: [], goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};
const AFTER: Overview = {
  ...BEFORE,
  transactions: [tx(1, { category: "travel" }), BEFORE.transactions[1]!],
  categories: [],
  cashFlow: [{ month: "2026-12", inCents: 0, outCents: 900, netCents: -900 }],
  spending: [spent("2026-12", "$9.00", "travel"), spent("2026-11", "$8.00", "travel")],
  rules: [],
  ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const json = (value: unknown) => new Response(JSON.stringify(value));
/** Answers the load with `overview`, and each POST with `reply`. */
function serve(overview: Overview, reply: () => Promise<Response>) {
  fetchMock.mockImplementation(async (_url, init) => (init.method === "POST" ? reply() : json(overview)));
}
const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", withIdleChat(fetchMock));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(overview = BEFORE, reply: () => Promise<Response> = async () => json(AFTER)) {
  serve(overview, reply);
  window.history.replaceState(null, "", "/analysis");
  const view = render(<App token={TOKEN} />);
  await screen.findByRole("heading", { level: 2, name: "Transactions" });
  return view;
}
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
const first = () => select("Category for Shop 1, Dec 1, 2026");
const choose = async (element: HTMLSelectElement, value: string) => {
  fireEvent.change(element, { target: { value } });
  await settle();
};
const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const live = (container: HTMLElement) => container.querySelector(".save-line [aria-live='polite']")!;

describe("category cells", () => {
  it("offers every category, with Unlabeled only on unlabeled rows and disabled", async () => {
    await open();
    const labels = [...first().options].map((o) => o.textContent);
    expect(labels).toHaveLength(18);
    expect(labels).toContain("Card payment");
    expect(labels).not.toContain("Unlabeled");
    expect(first().value).toBe("dining");
    const bare = select("Category for No description, Dec 1, 2026");
    expect(bare.options).toHaveLength(19);
    expect(bare.options[0]!.textContent).toBe("Unlabeled");
    expect(bare.options[0]!.disabled).toBe(true);
    expect(bare.value).toBe("");
  });

  it("saves a change and updates the row, spending and cash flow, keeping the search", async () => {
    const { container } = await open();
    const search = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.change(search, { target: { value: "shop" } });
    fireEvent.change(select("Month"), { target: { value: "2026-11" } });
    await choose(first(), "travel");
    expect(posts()).toHaveLength(1);
    const [url, init] = posts()[0]!;
    expect(url).toBe("/api/label");
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({ transactionId: "t1", category: "travel" });
    expect(first().value).toBe("travel");
    expect(search.value).toBe("shop");
    expect(select("Month").value).toBe("2026-11");
    expect(screen.getByText("Total: $8.00")).toBeTruthy();
    expect(screen.getByRole("table", { name: "Money in and out" }).textContent).toContain("$9.00");
    expect(live(container).textContent).toBe("Saved");
    expect(live(container).getAttribute("role")).toBeNull();
  });

  it("keeps the old value and shows the message on failure, until the next change", async () => {
    let fail = true;
    await open(BEFORE, async () => (fail ? new Response("That transaction no longer exists.", { status: 404 }) : json(AFTER)));
    await choose(first(), "travel");
    expect(first().value).toBe("dining");
    expect(screen.getByRole("alert").textContent).toBe(
      "Couldn't save: That transaction no longer exists. Reload the page to see the latest.",
    );
    expect(screen.getByRole("heading", { name: "Transactions" })).toBeTruthy();
    fail = false;
    await choose(first(), "travel");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(first().value).toBe("travel");
  });

  it("sends nothing while a change is being saved, without disabling controls", async () => {
    let finish: (reply: Response) => void = () => {};
    const { container } = await open(BEFORE, () => new Promise<Response>((done) => (finish = done)));
    await choose(first(), "travel");
    expect(live(container).textContent).toBe("Saving...");
    for (const control of [first(), screen.getByRole("button", { name: `Approve rule for ${HOSTILE}` })]) {
      expect(control.getAttribute("aria-disabled")).toBe("true");
      expect(control.hasAttribute("disabled")).toBe(false);
    }
    await choose(first(), "fees");
    fireEvent.click(screen.getByRole("button", { name: `Approve rule for ${HOSTILE}` }));
    fireEvent.click(screen.getByRole("button", { name: "Remove rule for Old Shop" }));
    expect(posts()).toHaveLength(1);
    finish(json(AFTER));
    await settle();
    expect(first().getAttribute("aria-disabled")).not.toBe("true");
  });

  it("locks the page when the token is refused", async () => {
    await open(BEFORE, async () => new Response("Unauthorized", { status: 401 }));
    await choose(first(), "travel");
    expect(screen.getByRole("heading", { name: "Open the link from your terminal" })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("spending by category", () => {
  it("shows the newest month first and another on request", async () => {
    await open();
    expect(headings()).toEqual(["Ask Claude", "Money in and out", "Cash forecast", "Debt payoff", "Spending by category", "Ways to cut costs", "Charts", "Your metrics", "Suggested rules", "Your rules", "Your categories", "Transactions", "Export"]);
    expect([...select("Month").options].map((o) => o.textContent)).toEqual(["December 2026 (so far)", "November 2026", "October 2026"]);
    const rows = () => within(screen.getByRole("table", { name: "Spending by category" }))
      .getAllByRole("row").map((r) => [...r.children].map((c) => c.textContent));
    expect(screen.getByText("Total: $2.00")).toBeTruthy();
    expect(rows()).toEqual([["Category", "Share", "Amount"], ["Dining", "100.0%", "$2.00"]]);
    fireEvent.change(select("Month"), { target: { value: "2026-11" } });
    expect(rows()[1]).toEqual(["Unlabeled", "100.0%", "$7.00"]);
    fireEvent.change(select("Month"), { target: { value: "2026-10" } });
    expect(screen.getByText("No spending this month.")).toBeTruthy();
    expect(screen.queryByRole("table", { name: "Spending by category" })).toBeNull();
  });

  it("shows - for no share, and is left out without months", async () => {
    await open({ ...BEFORE, spending: [{ month: "2026-12", total: "$0.00", groups: [{ category: "fees", amount: "$0.00", share: null, count: 2 }] }] });
    expect(screen.getByRole("table", { name: "Spending by category" }).textContent).toContain("Fees-$0.00");
    cleanup();
    await open({ ...BEFORE, spending: [] });
    expect(screen.queryByRole("heading", { name: "Spending by category" })).toBeNull();
  });
});

describe("rules", () => {
  it("shows a hostile merchant as text", async () => {
    const { container } = await open();
    expect(screen.getByText(`Always label ${HOSTILE} as Card payment`)).toBeTruthy();
    expect(screen.getByText("Matches 2 transactions and changes 1. Labels you set yourself stay.")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Old Shop")).toBeTruthy();
    expect(screen.getByText("Fees", { selector: "span" })).toBeTruthy();
    expect(screen.getByText("1 transaction")).toBeTruthy();
  });

  it("uses the singular for one match", async () => {
    await open({ ...BEFORE, ruleProposals: [{ id: "p", merchant: "A", category: "fees", matching: 1, changing: 0 }] });
    expect(screen.getByText("Matches 1 transaction and changes 0. Labels you set yourself stay.")).toBeTruthy();
  });

  it.each([
    [`Approve rule for ${HOSTILE}`, "/api/rules/approve", { id: "p1" }],
    [`Reject rule for ${HOSTILE}`, "/api/rules/reject", { id: "p1" }],
    ["Remove rule for Old Shop", "/api/rules/remove", { merchant: "Old Shop" }],
  ])("%s", async (name, path, body) => {
    await open();
    fireEvent.click(screen.getByRole("button", { name }));
    await settle();
    expect(posts().map(([url, init]) => [url, JSON.parse(init.body as string)])).toEqual([[path, body]]);
    expect(screen.queryByRole("heading", { name: "Suggested rules" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Your rules" })).toBeNull();
  });

  it("shows only the list that has something", async () => {
    await open({ ...BEFORE, ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [] });
    expect(headings()).not.toContain("Suggested rules");
    expect(headings()).toContain("Your rules");
  });
});

describe("the user's own categories", () => {
  const withMine: Overview = { ...BEFORE, categories: ["Kids", "<b>x</b>"], transactions: [tx(1, { category: "my_stuff" })] };
  const input = () => screen.getByRole("textbox", { name: "New category" }) as HTMLInputElement;
  const add = () => fireEvent.click(screen.getByRole("button", { name: "Add category" }));

  it("lists them as text and offers them on every transaction", async () => {
    const { container } = await open({ ...withMine, categories: ["Kids", "<b>x</b>", "my_stuff"] });
    const items = within(screen.getByRole("list", { name: "Your categories" })).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(["Kids", "<b>x</b>", "my_stuff"]);
    expect(container.querySelector("b")).toBeNull();
    const options = [...first().options];
    expect(options.slice(-3).map((o) => [o.value, o.textContent])).toEqual([["Kids", "Kids"], ["<b>x</b>", "<b>x</b>"], ["my_stuff", "my_stuff"]]);
    expect(first().value).toBe("my_stuff");
  });

  it("adds one, then empties the box", async () => {
    await open(BEFORE, async () => json({ ...BEFORE, categories: ["Kids"] }));
    add();
    fireEvent.change(input(), { target: { value: "  " } });
    add();
    await settle();
    expect(posts()).toHaveLength(0);
    fireEvent.change(input(), { target: { value: "Kids" } });
    add();
    await settle();
    expect(posts().map(([url, init]) => [url, JSON.parse(init.body as string)])).toEqual([["/api/categories/add", { name: "Kids" }]]);
    expect(input().value).toBe("");
    expect(first().options).toHaveLength(19);
  });

  it("keeps the name when it is refused", async () => {
    await open(BEFORE, async () => new Response("You already have that category.", { status: 400 }));
    fireEvent.change(input(), { target: { value: "Kids" } });
    add();
    await settle();
    expect(input().value).toBe("Kids");
    expect(screen.getByRole("alert").textContent).toContain("You already have that category.");
  });

  it("sends nothing while saving", async () => {
    await open(BEFORE, () => new Promise<Response>(() => {}));
    await choose(first(), "travel");
    fireEvent.change(input(), { target: { value: "Kids" } });
    add();
    expect(screen.getByRole("button", { name: "Add category" }).getAttribute("aria-disabled")).toBe("true");
    expect(posts()).toHaveLength(1);
  });
});

describe("postChange", () => {
  it("follows the load rules", async () => {
    const run = (reply: () => Promise<Response>) => {
      fetchMock.mockImplementation(reply);
      return postChange("tok", "/api/label", { a: 1 });
    };
    expect(await run(async () => json(AFTER))).toEqual({ status: "loaded", overview: AFTER });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/label", {
      method: "POST", headers: { Authorization: "Bearer tok", "Content-Type": "application/json" }, body: '{"a":1}',
    });
    expect(await run(async () => new Response("x", { status: 401 }))).toEqual({ status: "locked" });
    expect(await run(async () => new Response("bad", { status: 400 }))).toEqual({ status: "error", message: "bad" });
    expect(await run(async () => new Response("{cut"))).toEqual({ status: "error", message: NOT_RUNNING });
    expect(await run(async () => { throw new TypeError("no"); })).toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("review round 1", () => {
  it("shows the newest month when the chosen one leaves the list", () => {
    const view = render(<SpendingSection spending={BEFORE.spending} />);
    fireEvent.change(select("Month"), { target: { value: "2026-11" } });
    view.rerender(<SpendingSection spending={[BEFORE.spending[0]!]} />);
    expect(select("Month").value).toBe("2026-12");
    expect(screen.getByText("Total: $2.00")).toBeTruthy();
    view.rerender(<SpendingSection spending={[]} />);
    expect(screen.queryByRole("heading")).toBeNull();
    view.rerender(<SpendingSection spending={BEFORE.spending} />);
    expect(screen.getByRole("heading", { name: "Spending by category" })).toBeTruthy();
  });

  it("keeps Your rules in place when the last suggestion goes, without key warnings", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const show = (proposals: Overview["ruleProposals"]) => (
      <RulesSection proposals={proposals} rules={BEFORE.rules} saving={false} onChange={() => {}} />
    );
    const view = render(show(BEFORE.ruleProposals));
    const remove = screen.getByRole("button", { name: "Remove rule for Old Shop" });
    view.rerender(show([]));
    expect(screen.getByRole("button", { name: "Remove rule for Old Shop" })).toBe(remove);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  // The stylesheet hangs the layout on these classes.
  it("marks the merchant of a rule and the spending total", async () => {
    await open();
    expect(screen.getByText("Old Shop").className).toBe("merchant");
    expect(screen.getByText("Total: $2.00").className).toBe("total");
    fireEvent.change(select("Month"), { target: { value: "2026-10" } });
    expect(screen.getByText("No spending this month.").className).toBe("total");
  });

  it.each([
    ["That suggestion is no longer waiting.", "Couldn't save: That suggestion is no longer waiting. Reload the page to see the latest."],
    ["Internal error", "Couldn't save: Internal error. Reload the page to see the latest."],
    [NOT_RUNNING, NOT_RUNNING],
  ])("says what to do after the failure %j", (message, shown) => {
    render(<SaveStatus save={{ status: "error", message }} />);
    expect(screen.getByRole("alert").textContent).toBe(shown);
  });
});
