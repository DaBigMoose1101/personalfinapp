// @vitest-environment jsdom
import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { withIdleChat } from "./chat-stub.ts";

const TOKEN = "ab".repeat(32);

const account = (id: string, name: string, type: Account["type"], balanceCents: number): Account => ({
  id, name, institution: `${name} Bank`, type, balanceCents, creditLimitCents: null,
});

const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
  id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100 - n, description: `BANK TEXT ${n}`,
  merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, receipt: null, category: "dining", ...fields,
});

const OVERVIEW: Overview = {
  dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", revision: 1,
  charts: [],
  accounts: [
    account("chk", "Everyday", "checking", 123456),
    account("sav", "Rainy", "savings", 600000),
    account("card", "Rewards", "credit", -300000),
    account("loan", "Auto", "loan", -100),
  ],
  transactions: [
    tx(1, { pending: true, accountId: "card" }),
    tx(2, { merchant: null, category: null, accountId: "gone" }),
    tx(3, { merchant: null, description: "" }),
    tx(4, { merchant: null, description: "<img src=x>", amountCents: 250000, category: "card_payment" }),
  ],
  categories: [],
  cashFlow: [
    { month: "2026-12", inCents: 500000, outCents: 200000, netCents: 300000 },
    { month: "2026-11", inCents: 0, outCents: -400, netCents: 400 },
  ],
  spending: [
    { month: "2026-12", total: "$2,000.00", groups: [{ category: "dining", amount: "$2,000.00", share: "100.0%", count: 1 }] },
  ],
  rules: [],
  ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};

const many = (count: number): Overview => ({
  ...OVERVIEW,
  transactions: Array.from({ length: count }, (_, i) => tx(i + 1)),
});

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const json = (value: unknown) => new Response(JSON.stringify(value));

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

async function loaded(overview: Overview = OVERVIEW, path = "/analysis") {
  window.history.replaceState(null, "", path);
  fetchMock.mockImplementation(async () => json(overview));
  const view = render(<App token={TOKEN} />);
  await screen.findByRole("heading", { level: 2, name: "Transactions", hidden: true });
  return view;
}

const table = (name: string) => screen.getByRole("table", { name });
/** The body rows of a table, each as the text of its cells. */
const rows = (name: string) =>
  within(table(name))
    .getAllByRole("row")
    .slice(1)
    .map((row) =>
      // A category cell reads as its chosen option.
      [...row.children].map((cell) => cell.querySelector("select")?.selectedOptions[0]?.textContent ?? cell.textContent ?? ""),
    );

describe("App states", () => {
  it("has one h1 with the app name, in the header", () => {
    render(<App token={null} />);
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]?.textContent).toBe("Personal Finance");
    expect(headings[0]?.closest("header")).not.toBeNull();
  });

  function expectLocked() {
    expect(screen.getByRole("heading", { level: 2, name: "Open the link from your terminal" })).toBeTruthy();
    expect(screen.getByText("Run npm start, then open the full address it prints.")).toBeTruthy();
  }

  it("without a token, says to open the link and makes no request", () => {
    render(<App token={null} />);
    expectLocked();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("says the same when the server refuses the token", async () => {
    fetchMock.mockImplementation(async () => new Response("Unauthorized", { status: 401 }));
    render(<App token={TOKEN} />);
    await screen.findByRole("heading", { name: "Open the link from your terminal" });
    expectLocked();
  });

  it("sends the token and shows loading, then cancels on unmount", () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    const view = render(<App token={TOKEN} />);
    expect(screen.getByRole("status").textContent).toBe("Loading your finances...");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/overview");
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
    expect(init.signal?.aborted).toBe(false);
    view.unmount();
    expect(init.signal?.aborted).toBe(true);
  });

  it("shows the reply text of a failure, and Try again succeeds", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("accounts.json is damaged: not valid JSON", { status: 500 }));
    fetchMock.mockImplementation(async () => json(OVERVIEW));
    render(<App token={TOKEN} />);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Couldn't load your finances")).toBeTruthy();
    expect(within(alert).getByText("accounts.json is damaged: not valid JSON")).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: "Try again" }));
    await screen.findByRole("heading", { name: "Accounts" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("shows loading while trying again", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("Internal error", { status: 500 }));
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    render(<App token={TOKEN} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect((await screen.findByRole("status")).textContent).toBe("Loading your finances...");
  });

  it("says the app isn't running on a network failure", async () => {
    fetchMock.mockImplementation(async () => {
      throw new TypeError("fetch failed");
    });
    render(<App token={TOKEN} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your finances");
    expect(alert.textContent).toContain("The app isn't running. Start it with npm start.");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("says there are no accounts yet", async () => {
    fetchMock.mockImplementation(async () => json({ accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], revision: 1, charts: [] }));
    render(<App token={TOKEN} />);
    await screen.findByRole("heading", { level: 2, name: "No accounts yet" });
    expect(screen.getByText("Run npm run sample-data in the project folder, then reload this page.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/Showing sample data/)).toBeNull();
  });
});

describe("App loaded", () => {
  it("shows the note and its sections, with no inline styles", async () => {
    const { container } = await loaded();
    expect(screen.getByText("Showing sample data. These accounts and transactions are made up.")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Money in and out", "Ask Claude", "Cash forecast", "Debt payoff", "Spending by category", "Ways to cut costs", "Charts", "Your metrics", "Your categories", "Transactions", "Export",
    ]);
    expect(container.querySelectorAll("[style]")).toHaveLength(0);
  });

  it("lists the accounts", async () => {
    await loaded(OVERVIEW, "/");
    expect(rows("Accounts")).toEqual([
      ["Everyday", "Everyday Bank", "Checking", "$1,234.56"],
      ["Rainy", "Rainy Bank", "Savings", "$6,000.00"],
      ["Rewards", "Rewards Bank", "Credit card", "$3,000.00 owed"],
      ["Auto", "Auto Bank", "Loan", "$1.00 owed"],
    ]);
  });

  it("shows money in and out per month, marking the current month", async () => {
    await loaded();
    expect(rows("Money in and out")).toEqual([
      ["December 2026 (so far)", "$5,000.00", "$2,000.00", "$3,000.00"],
      ["November 2026", "$0.00", "-$4.00", "$4.00"],
    ]);
    expect(
      screen.getByText("Moves between your own accounts, including card and loan payments, aren't counted. Interest is."),
    ).toBeTruthy();
  });

  it("lists transactions, with pending, missing names and accounts in words", async () => {
    const { container } = await loaded();
    expect(rows("Transactions")).toEqual([
      ["Dec 1, 2026", "Shop 1 Pending", "Dining", "Rewards", "-$1.01"],
      ["Dec 1, 2026", "BANK TEXT 2", "Unlabeled", "Unknown account", "-$1.02"],
      ["Dec 1, 2026", "No description", "Dining", "Everyday", "-$1.03"],
      ["Dec 1, 2026", "<img src=x>", "Card payment", "Everyday", "$2,500.00"],
    ]);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("4 transactions");
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("marks the date cells, which the stylesheet keeps on one line", async () => {
    await loaded();
    const cells = within(table("Transactions")).getAllByRole("row").slice(1).map((row) => row.children[0]);
    expect(cells).toHaveLength(4);
    for (const cell of cells) expect(cell?.classList.contains("date")).toBe(true);
  });

  const search = (value: string) =>
    fireEvent.change(screen.getByRole("searchbox", { name: "Search transactions" }), { target: { value } });
  const count = () => screen.getByRole("status").textContent;
  const shown = () => rows("Transactions").length;
  const more = () => fireEvent.click(screen.getByRole("button", { name: "Show more" }));

  it("shows 50 rows, 50 more on request, and 50 again when the query changes", async () => {
    await loaded(many(120));
    expect(shown()).toBe(50);
    expect(count()).toBe("120 transactions");
    more();
    expect(shown()).toBe(100);
    more();
    expect(shown()).toBe(120);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
    search("shop");
    expect(shown()).toBe(50);
    expect(count()).toBe("120 of 120 transactions");
    more();
    search("");
    expect(shown()).toBe(50);
    expect(count()).toBe("120 transactions");
  });

  it("searches all transactions as the user types", async () => {
    await loaded(many(120));
    search("Shop 11");
    // 11 and 110 to 119.
    expect(count()).toBe("11 of 120 transactions");
    expect(shown()).toBe(11);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("words the count by the total, not by the number of matches", async () => {
    await loaded(many(120));
    search("Shop 120");
    expect(count()).toBe("1 of 120 transactions");
  });

  it("says when nothing matches", async () => {
    await loaded(many(60));
    search("zzz");
    expect(screen.getByText("No transactions match your search.")).toBeTruthy();
    expect(count()).toBe("0 of 60 transactions");
    expect(screen.queryByRole("table", { name: "Transactions" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("does not say nothing matches when there are no transactions and no search", async () => {
    await loaded({ ...OVERVIEW, transactions: [], cashFlow: [], categories: [], spending: [] });
    expect(count()).toBe("0 transactions");
    expect(screen.queryByText("No transactions match your search.")).toBeNull();
  });
});

describe("cash forecast", () => {
  it("comes after money in and out and the chat", async () => {
    const { container } = await loaded();
    const headings = [...container.querySelectorAll("h2")].map((h) => h.textContent);
    const first = headings.indexOf("Money in and out");
    expect(headings.slice(first, first + 3)).toEqual(["Money in and out", "Ask Claude", "Cash forecast"]);
    expect(screen.getByText("Add a checking or savings account to see a forecast.")).toBeTruthy();
  });
});
