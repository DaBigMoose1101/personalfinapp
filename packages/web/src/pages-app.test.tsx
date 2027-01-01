// @vitest-environment jsdom
// Spec 023: the dashboard as three pages.
import type { ChatState } from "@finapp/shared/chat";
import type { Overview } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";

const TOKEN = "ab".repeat(32);

const receipt = {
  id: "r1", merchant: "Cafe", amountCents: 500, date: "2026-12-01", subject: "Your receipt",
  receivedAt: "2026-12-01T12:00:00.000Z", mentionsRefund: false, possibleDuplicate: false,
};

const FULL: Overview = {
  dataSet: "sandbox", receiptSuggestions: [receipt], receiptChoices: [], exportsDir: "/data/sandbox/exports", revision: 2,
  charts: [],
  accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 100, creditLimitCents: null }],
  transactions: [{
    id: "t1", accountId: "chk", date: "2026-12-01", amountCents: -100, description: "SHOP", merchant: "Shop",
    pending: false, pendingTransactionId: null, receipt: null, category: "dining",
  }],
  categories: [],
  cashFlow: [{ month: "2026-12", inCents: 0, outCents: 100, netCents: -100 }],
  spending: [{ month: "2026-12", total: "$1.00", groups: [{ category: "dining", amount: "$1.00", share: "100.0%", count: 1 }] }],
  rules: [{ merchant: "Old", category: "fees", matching: 1 }],
  ruleProposals: [{ id: "p1", merchant: "Shop", category: "fees", matching: 1, changing: 1 }],
  budgets: [{ category: "travel", limitCents: 100, spentCents: 0 }],
  goals: [{ name: "Vacation", targetCents: 100, targetDate: null }],
  budgetProposals: [{ id: "b1", category: "dining", limitCents: 45000, spentCents: 12000, currentLimitCents: null }],
  goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null },
  spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [],
  costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] },
  debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};
const EMPTY: Overview = {
  ...FULL, revision: 1, receiptSuggestions: [], accounts: [], transactions: [], cashFlow: [], spending: [], rules: [], ruleProposals: [],
  budgets: [], goals: [], budgetProposals: [],
};

const H2: Record<string, string[]> = {
  home: ["At a glance", "Receipts to review", "Accounts", "Spending limit"],
  analysis: [
    "Money in and out", "Ask Claude", "Cash forecast", "Debt payoff", "Spending by category", "Ways to cut costs", "Charts",
    "Your metrics", "Suggested budgets and goals", "Your budgets", "Your goals", "Suggested rules", "Your rules",
    "Your categories", "Transactions", "Export",
  ],
  account: ["Banks", "Email", "Import"],
};
const PAGE_LIST = [
  ["/", "home", "Home"],
  ["/analysis", "analysis", "Analysis"],
  ["/account", "account", "Account"],
] as const;

const json = (value: unknown) => new Response(JSON.stringify(value));
let overview: Overview;
let chat: ChatState;
const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length;
const scrollTo = vi.fn();
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  window.history.replaceState(null, "", "/");
  scrollTo.mockReset();
  vi.stubGlobal("scrollTo", scrollTo);
  overview = FULL;
  chat = { agent: "claude", status: "idle", messages: [], error: null };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    switch (url) {
      case "/api/overview": return json(overview);
      case "/api/revision": return json({ revision: overview.revision });
      case "/api/chat": return json(chat);
      case "/api/chat/send": {
        const { text } = JSON.parse(String(init.body)) as { text: string };
        chat = { ...chat, status: "working", messages: [...chat.messages, { role: "user", text }] };
        return json(chat);
      }
      case "/api/email": return json({ sample: false, checking: false, setup: null, inboxes: [] });
      case "/api/banks":
        return json({ status: "idle", setup: null, linkUrl: null, signInBankId: null, banks: [], error: null, slots: null });
      default: throw new TypeError("no route");
    }
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open(path = "/") {
  window.history.replaceState(null, "", path);
  const view = render(<StrictMode><App token={TOKEN} /></StrictMode>);
  await wait();
  return view;
}
const nav = () => screen.getByRole("navigation", { name: "Pages" });
const navLink = (name: string) => within(nav()).getByRole("link", { name }) as HTMLAnchorElement;
const click = async (element: Element) => {
  fireEvent.click(element);
  await wait();
};
const visit = (label: string) => click(navLink(label));
const pop = async (path: string) => {
  await act(async () => {
    window.history.replaceState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await wait();
};
const visibleH2 = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const current = () => [...nav().querySelectorAll("[aria-current]")].map((a) => [a.textContent, a.getAttribute("aria-current")]);
const pageDiv = (id: string) => document.querySelector<HTMLElement>(`[data-page="${id}"]`)!;

function expectPage(path: string, label: string) {
  expect(window.location.pathname).toBe(path);
  expect(current()).toEqual([[label, "page"]]);
  expect(document.title).toBe(`${label} - Personal Finance`);
}

describe("addresses (AC3)", () => {
  it.each(PAGE_LIST)("%s shows its page, link and title", async (path, id, label) => {
    await open(path);
    expectPage(path, label);
    expect(visibleH2()).toEqual(H2[id]);
    expect(document.activeElement).toBe(document.body);
  });
});

describe("sections (AC4)", () => {
  it("puts every section in exactly one of three always-mounted pages", async () => {
    const view = await open();
    const main = view.container.querySelector("main")!;
    expect([...main.querySelectorAll("[data-page]")].map((d) => [d.getAttribute("data-page"), d.hasAttribute("hidden")])).toEqual([
      ["home", false], ["analysis", true], ["account", true],
    ]);
    for (const [, id] of PAGE_LIST) {
      expect([...pageDiv(id).querySelectorAll("h2")].map((h) => h.textContent)).toEqual(H2[id]);
    }
    expect(main.querySelectorAll("h2")).toHaveLength(Object.values(H2).flat().length);
    for (const section of main.querySelectorAll("section")) expect(section.closest("[data-page]")).not.toBeNull();
    expect(view.container.querySelectorAll("[style]")).toHaveLength(0);
    expect(main.querySelector(":scope > [data-page='account'] ~ .save-line")).not.toBeNull();
  });

  it("shows the data note once, above the pages, on all three", async () => {
    await open();
    for (const [, id, label] of PAGE_LIST) {
      await visit(label);
      const notes = screen.getAllByText("Showing Plaid sandbox data. These banks and transactions are made up.");
      expect(notes).toHaveLength(1);
      expect(notes[0]!.closest("[data-page], [hidden]"), id).toBeNull();
      expect(notes[0]!.compareDocumentPosition(pageDiv("home")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("has no Banks on Account for sample data", async () => {
    overview = { ...FULL, dataSet: "sample" };
    await open("/account");
    expect(visibleH2()).toEqual(["Email", "Import"]);
  });
});

describe("moving (AC5, AC6)", () => {
  it("changes page, address and title by link without loading again", async () => {
    await open();
    const loads = calls("/api/overview");
    const page = document.querySelector("h1");
    const length = window.history.length;
    await visit("Analysis");
    expectPage("/analysis", "Analysis");
    expect(visibleH2()).toEqual(H2.analysis);
    await visit("Account");
    expectPage("/account", "Account");
    expect(window.history.length).toBe(length + 2);
    await visit("Account");
    expect(window.history.length).toBe(length + 2);
    await visit("Home");
    expectPage("/", "Home");
    expect(document.querySelector("h1")).toBe(page);
    expect(calls("/api/overview")).toBe(loads);
    expect(window.location.href).not.toContain("token");
  });

  it("follows back and forward", async () => {
    await open();
    const loads = calls("/api/overview");
    await visit("Analysis");
    await act(async () => { window.history.back(); await vi.advanceTimersByTimeAsync(50); });
    expectPage("/", "Home");
    expect(visibleH2()).toEqual(H2.home);
    await act(async () => { window.history.forward(); await vi.advanceTimersByTimeAsync(50); });
    expectPage("/analysis", "Analysis");
    expect(visibleH2()).toEqual(H2.analysis);
    await pop("/account");
    expectPage("/account", "Account");
    expect(calls("/api/overview")).toBe(loads);
    expect(window.location.href).not.toContain("token");
  });
});

describe("what is kept (AC7)", () => {
  const input = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });

  it("keeps the conversation, drafts, search, budget edit, email form and statement", async () => {
    await open("/analysis");
    const loads = calls("/api/overview");
    type("Your message", "first question");
    await click(screen.getByRole("button", { name: "Send" }));
    type("Your message", "half typed");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "sho" } });
    await click(screen.getByRole("button", { name: "Edit budget for Dining" }));
    type("Monthly limit", "475");

    await visit("Account");
    type("Email address", "r@example.com");
    type("App password", "not-a-real-password");
    const file = new File(["Date,Description,Amount\n01/05/2026,Tea,-5.00\n"], "statement.csv");
    fireEvent.change(input("Statement file"), { target: { files: [file] } });
    await wait(10);
    expect(screen.getByRole("table", { name: "Statement preview" })).toBeTruthy();

    chat = { ...chat, status: "idle", messages: [...chat.messages, { role: "agent", text: "the reply" }] };
    await wait(600);
    await visit("Home");
    await visit("Analysis");
    expect(screen.getByRole("log").textContent).toContain("first question");
    expect(screen.getByRole("log").textContent).toContain("the reply");
    expect(input("Your message").value).toBe("half typed");
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("sho");
    expect(input("Monthly limit").value).toBe("475");

    await visit("Account");
    expect(input("Email address").value).toBe("r@example.com");
    expect(input("App password").value).toBe("not-a-real-password");
    expect(screen.getByRole("table", { name: "Statement preview" })).toBeTruthy();
    expect(calls("/api/chat/send")).toBe(1);
    expect(calls("/api/chat/new")).toBe(0);
    expect(calls("/api/overview")).toBe(loads);
  });

  it("scrolls the chat to a reply that came while another page was shown", async () => {
    await open("/analysis");
    const log = screen.getByRole("log");
    const size = { height: 500, top: 400 };
    Object.defineProperty(log, "scrollHeight", { get: () => (log.closest("[hidden]") ? 0 : size.height) });
    Object.defineProperty(log, "clientHeight", { get: () => (log.closest("[hidden]") ? 0 : 100) });
    Object.defineProperty(log, "scrollTop", { get: () => size.top, set: (v: number) => { size.top = v; } });
    type("Your message", "q");
    await click(screen.getByRole("button", { name: "Send" }));
    await visit("Home");
    size.height = 900;
    size.top = 400;
    chat = { ...chat, status: "idle", messages: [...chat.messages, { role: "agent", text: "the reply" }] };
    await wait(600);
    expect(size.top).toBe(400);
    await visit("Analysis");
    expect(size.top).toBe(900);
  });
});

describe("no accounts (AC9)", () => {
  it.each([
    ["sample", "Run npm run sample-data in the project folder, then reload this page.", "Import a statement on the Account page"],
    ["sandbox", "Connect a bank to see its accounts and transactions.", "Connect a bank on the Account page"],
    ["production", "Connect a bank to see its accounts and transactions.", "Connect a bank on the Account page"],
  ] as const)("points to Account from Home and Analysis for %s", async (dataSet, text, linkText) => {
    overview = { ...EMPTY, dataSet };
    await open();
    expect(visibleH2()).toEqual(["No accounts yet"]);
    expect(screen.getByText(text)).toBeTruthy();
    const home = pageDiv("home").querySelector("section.empty-state")!;
    expect([...home.children].map((c) => [c.tagName, c.textContent])).toEqual([["H2", "No accounts yet"], ["P", text], ["P", linkText]]);
    expect(screen.queryByText(/Showing .*data|Showing your real/)).toBeNull();

    await click(screen.getByRole("link", { name: linkText }));
    expectPage("/account", "Account");
    expect(document.activeElement).toBe(navLink("Account"));
    expect(visibleH2()).toEqual(dataSet === "sample" ? ["Email", "Import"] : H2.account);

    await visit("Analysis");
    expect(visibleH2()).toEqual(["Nothing to analyze yet"]);
    const analysis = pageDiv("analysis").querySelector("section.empty-state")!;
    expect([...analysis.children].map((c) => c.textContent)).toEqual([
      "Nothing to analyze yet", "This page fills in once you have an account.", "Go to the Account page",
    ]);
    await click(screen.getByRole("link", { name: "Go to the Account page" }));
    expectPage("/account", "Account");
  });

  it("stays on Account, with what was typed, when the first accounts arrive", async () => {
    overview = EMPTY;
    await open("/account");
    const address = screen.getByLabelText("Email address") as HTMLInputElement;
    fireEvent.change(address, { target: { value: "r@example.com" } });
    overview = FULL;
    await wait(2100);
    expectPage("/account", "Account");
    expect(visibleH2()).toEqual(H2.account);
    expect(screen.getByLabelText("Email address")).toBe(address);
    expect(address.value).toBe("r@example.com");
  });
});

describe("the nav without data (AC10)", () => {
  async function works() {
    for (const [path, , label] of [...PAGE_LIST].reverse()) {
      await visit(label);
      expectPage(path, label);
      expect(nav().closest("header")).not.toBeNull();
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    }
  }

  it("works while locked", async () => {
    render(<App token={null} />);
    await works();
    expect(screen.getByRole("heading", { name: "Open the link from your terminal" })).toBeTruthy();
  });

  it("works while loading", async () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));
    await open();
    await works();
    expect(screen.getByRole("status").textContent).toBe("Loading your finances...");
  });

  it("works after an error", async () => {
    fetchMock.mockImplementation(async () => new Response("Internal error", { status: 500 }));
    await open();
    await works();
    expect(screen.getByRole("alert").textContent).toContain("Couldn't load your finances");
  });
});

describe("focus and hidden pages (AC11)", () => {
  it("focuses the new page's link after nav and after back", async () => {
    await open();
    expect(document.activeElement).toBe(document.body);
    navLink("Analysis").focus();
    await visit("Analysis");
    expect(document.activeElement).toBe(navLink("Analysis"));
    screen.getByRole("searchbox").focus();
    await pop("/");
    expect(document.activeElement).toBe(navLink("Home"));
  });

  it("keeps hidden sections out of reach", async () => {
    await open();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Email" })).toBeNull();
    for (const [, id] of PAGE_LIST.slice(1)) expect(pageDiv(id).hidden).toBe(true);
  });
});
