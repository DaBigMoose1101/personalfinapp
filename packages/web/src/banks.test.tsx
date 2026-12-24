// @vitest-environment jsdom
// AC12: the Banks section.
import type { BankState } from "@finapp/shared/banks";
import type { Overview } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { BANKS_POLL_MS, requestBanks, useBanks } from "./banks.ts";
import { BankRow, BanksSection } from "./BanksSection.tsx";
import { NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const bank = { id: "1", name: "Platypus", syncedAt: "2026-03-01T12:00:00.000Z", skippedAccounts: 0, error: null };
const state = (fields: Partial<BankState> = {}): BankState => ({ status: "idle", setup: null, linkUrl: null, banks: [], error: null, ...fields });
const linking = state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" });
const json = (value: unknown) => new Response(JSON.stringify(value));
const text = (body: string, status: number) => new Response(body, { status });

const EMPTY: Overview = {
  revision: 1, dataSet: "sandbox", exportsDir: "/data/sample/exports", accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], charts: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};
const FULL: Overview = {
  ...EMPTY, revision: 2,
  accounts: [{ id: "a", name: "Everyday", institution: "Platypus", type: "checking", balanceCents: 1, creditLimitCents: null }],
};

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
let replies: Record<string, () => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  replies = { "/api/banks": () => json(state()), "/api/chat": () => json({ status: "idle", messages: [], error: null }) };
  fetchMock.mockImplementation(async (url) => {
    const reply = replies[url];
    if (!reply) throw new TypeError("no route");
    return reply();
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
async function open(onLocked = () => {}) {
  const view = render(<BanksSection token={TOKEN} onLocked={onLocked} />);
  await pass();
  return view;
}
const button = (name: string) => screen.getByRole("button", { name });
const click = async (name: string) => {
  fireEvent.click(button(name));
  await pass();
};
const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);

describe("requestBanks", () => {
  const signal = new AbortController().signal;

  it("GETs with the token, and POSTs an empty object", async () => {
    replies["/api/banks/sync"] = () => json(state());
    await expect(requestBanks(TOKEN, "/api/banks", false, signal)).resolves.toEqual({ status: "ok", banks: state() });
    await requestBanks(TOKEN, "/api/banks/sync", true, signal);
    expect(calls("/api/banks")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
    expect(calls("/api/banks")[0]![1].method ?? "GET").toBe("GET");
    expect(calls("/api/banks/sync")[0]![1]).toMatchObject({
      method: "POST", body: "{}", headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    });
  });

  it("names 401, other errors and no server", async () => {
    replies["/api/banks"] = () => text("Unauthorized", 401);
    await expect(requestBanks(TOKEN, "/api/banks", false, signal)).resolves.toEqual({ status: "locked" });
    replies["/api/banks"] = () => text("busy", 409);
    await expect(requestBanks(TOKEN, "/api/banks", false, signal)).resolves.toEqual({ status: "error", message: "busy" });
    await expect(requestBanks(TOKEN, "/none", false, signal)).resolves.toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("useBanks", () => {
  it("loads once and does not poll while idle", async () => {
    const hook = renderHook(() => useBanks(TOKEN, () => {}));
    await pass(20_000);
    expect(calls("/api/banks")).toHaveLength(1);
    expect(hook.result.current.banks).toEqual(state());
  });

  it.each(["connecting", "syncing"] as const)("polls every 2 seconds while %s", async (status) => {
    replies["/api/banks"] = () => json(state({ status }));
    renderHook(() => useBanks(TOKEN, () => {}));
    await pass();
    await pass(BANKS_POLL_MS - 1);
    expect(calls("/api/banks")).toHaveLength(1);
    expect(BANKS_POLL_MS).toBe(2000);
    await pass(1);
    expect(calls("/api/banks")).toHaveLength(2);
    replies["/api/banks"] = () => json(state());
    await pass(BANKS_POLL_MS);
    await pass(20_000);
    expect(calls("/api/banks")).toHaveLength(3);
  });

  it("retries a failed load", async () => {
    replies["/api/banks"] = () => text("Internal error", 500);
    const hook = renderHook(() => useBanks(TOKEN, () => {}));
    await pass();
    expect(hook.result.current.problem).toBe("Internal error");
    replies["/api/banks"] = () => json(state());
    await pass(BANKS_POLL_MS);
    expect(hook.result.current.problem).toBeNull();
    expect(hook.result.current.banks).toEqual(state());
  });

  it("stops on 401 and calls onLocked", async () => {
    replies["/api/banks"] = () => text("Unauthorized", 401);
    const onLocked = vi.fn();
    renderHook(() => useBanks(TOKEN, onLocked));
    await pass(20_000);
    expect(onLocked).toHaveBeenCalledTimes(1);
    expect(calls("/api/banks")).toHaveLength(1);
  });

  it("stops polling on unmount", async () => {
    replies["/api/banks"] = () => json(state({ status: "syncing" }));
    const hook = renderHook(() => useBanks(TOKEN, () => {}));
    await pass();
    hook.unmount();
    await pass(20_000);
    expect(calls("/api/banks")).toHaveLength(1);
  });
});

describe("BanksSection", () => {
  it("offers to connect, and to sync only when a bank exists", async () => {
    await open();
    expect(screen.getByRole("heading", { name: "Banks" })).toBeTruthy();
    expect(button("Connect a bank").getAttribute("aria-disabled")).toBe("false");
    expect(screen.queryByRole("button", { name: "Sync" })).toBeNull();
    cleanup();
    replies["/api/banks"] = () => json(state({ banks: [bank] }));
    await open();
    expect(button("Sync").getAttribute("aria-disabled")).toBe("false");
    expect(screen.getByText("Platypus")).toBeTruthy();
    // Noon UTC, so March 1 or 2 in every time zone.
    expect(screen.getByText(/^Last synced Mar [12], 2026, \d{1,2}:00\s(AM|PM)$/)).toBeTruthy();
  });

  it("shows the setup message instead of the buttons", async () => {
    replies["/api/banks"] = () => json(state({ setup: "Add the keys.", banks: [bank] }));
    await open();
    expect(screen.getByText("Add the keys.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("connects: shows the link, then cancels", async () => {
    replies["/api/banks/connect"] = () => { replies["/api/banks"] = () => json(linking); return json(linking); };
    replies["/api/banks/cancel"] = () => { replies["/api/banks"] = () => json(state()); return json(state()); };
    await open();
    await click("Connect a bank");
    expect(calls("/api/banks/connect")).toHaveLength(1);
    const link = screen.getByRole("link", { name: "Continue to Plaid" });
    expect(link.getAttribute("href")).toBe(linking.linkUrl);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(screen.getByText("Finish in the Plaid tab, then come back here.")).toBeTruthy();
    expect(button("Connect a bank").getAttribute("aria-disabled")).toBe("true");
    await click("Connect a bank");
    expect(calls("/api/banks/connect")).toHaveLength(1);
    await click("Cancel");
    expect(calls("/api/banks/cancel")).toHaveLength(1);
    expect(screen.queryByRole("link")).toBeNull();
    expect(document.activeElement).toBe(button("Connect a bank"));
  });

  it("syncs and says so", async () => {
    const syncing = state({ status: "syncing", banks: [bank] });
    replies["/api/banks"] = () => json(state({ banks: [bank] }));
    replies["/api/banks/sync"] = () => { replies["/api/banks"] = () => json(syncing); return json(syncing); };
    await open();
    await click("Sync");
    expect(screen.getByRole("status").textContent).toBe("Syncing...");
    expect(button("Sync").getAttribute("aria-disabled")).toBe("true");
    await click("Sync");
    expect(calls("/api/banks/sync")).toHaveLength(1);
    replies["/api/banks"] = () => json(state({ banks: [bank] }));
    await pass(BANKS_POLL_MS);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("does not send a second connect while one is on its way", async () => {
    replies["/api/banks/connect"] = () => new Promise<Response>(() => {});
    await open();
    await click("Connect a bank");
    await click("Connect a bank");
    expect(calls("/api/banks/connect")).toHaveLength(1);
  });

  it("keeps a failed action's message after checking the state", async () => {
    replies["/api/banks/connect"] = () => text("Couldn't reach Plaid. Try again.", 502);
    await open();
    await click("Connect a bank");
    await pass(10_000);
    expect(alerts()).toEqual(["Couldn't reach Plaid. Try again."]);
    expect(calls("/api/banks")).toHaveLength(2);
    replies["/api/banks/connect"] = () => json(state());
    await click("Connect a bank");
    expect(alerts()).toEqual([]);
  });

  it.each(["connect", "sync", "cancel"])("shows a failed %s through a failed check and its retry", async (action) => {
    const before = action === "cancel" ? linking : state({ banks: [bank] });
    replies["/api/banks"] = () => json(before);
    replies[`/api/banks/${action}`] = () => {
      replies["/api/banks"] = () => text("Internal error", 500);
      return text("Plaid down", 502);
    };
    await open();
    await click({ connect: "Connect a bank", sync: "Sync", cancel: "Cancel" }[action]!);
    expect(alerts()).toEqual(["Plaid down"]);
    replies["/api/banks"] = () => json(state({ banks: [bank] }));
    await pass(BANKS_POLL_MS);
    expect(alerts()).toEqual(["Plaid down"]);
    await pass(60_000);
    expect(alerts()).toEqual(["Plaid down"]);
  });

  it("drops a failed check's message once a check succeeds after an action", async () => {
    replies["/api/banks"] = () => text("Internal error", 500);
    const hook = renderHook(() => useBanks(TOKEN, () => {}));
    await pass();
    replies["/api/banks/sync"] = () => text("Plaid down", 502);
    await act(async () => hook.result.current.sync());
    await pass();
    expect(hook.result.current.problem).toBe("Plaid down");
    replies["/api/banks"] = () => json(state());
    await pass(BANKS_POLL_MS);
    expect(hook.result.current.problem).toBe("Plaid down");
    replies["/api/banks/sync"] = () => json(state());
    await act(async () => hook.result.current.sync());
    await pass();
    expect(hook.result.current.problem).toBeNull();
  });

  it("shows the section's and each bank's errors as alerts", async () => {
    replies["/api/banks"] = () => json(state({ error: "The bank wasn't connected.", banks: [{ ...bank, error: "Bank trouble." }] }));
    await open();
    expect(alerts()).toEqual(["The bank wasn't connected.", "Bank trouble."]);
  });

  it("calls onLocked on a 401", async () => {
    replies["/api/banks/connect"] = () => text("Unauthorized", 401);
    const onLocked = vi.fn();
    await open(onLocked);
    await click("Connect a bank");
    expect(onLocked).toHaveBeenCalled();
  });
});

describe("BankRow", () => {
  it.each([[1, "1 account of a kind the app doesn't support"], [3, "3 accounts of a kind the app doesn't support"]])(
    "counts %s skipped",
    (skippedAccounts, line) => {
      render(<ul><BankRow bank={{ ...bank, skippedAccounts, syncedAt: null }} /></ul>);
      expect(screen.getByText(line)).toBeTruthy();
      expect(screen.getByText("Not synced yet")).toBeTruthy();
    },
  );

  it("shows a hostile name as text", () => {
    const view = render(<ul><BankRow bank={{ ...bank, name: "<img src=x>", error: "<img src=y>" }} /></ul>);
    expect(screen.getByText("<img src=x>")).toBeTruthy();
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.textContent).not.toContain("accounts of a kind");
  });
});

describe("the sandbox dashboard", () => {
  let overview: Overview;
  let revision: number;
  beforeEach(() => {
    overview = EMPTY;
    revision = 1;
    replies["/api/overview"] = () => json(overview);
    replies["/api/revision"] = () => json({ revision });
  });
  async function app() {
    const view = render(<App token={TOKEN} />);
    await pass();
    return view;
  }

  it("shows Banks on an empty page, and keeps it when the first accounts arrive", async () => {
    const view = await app();
    expect(screen.getByRole("heading", { name: "No accounts yet" })).toBeTruthy();
    expect(screen.getByText("Connect a bank to see its accounts and transactions.")).toBeTruthy();
    const section = view.container.querySelector("section.banks");
    expect(view.container.querySelector("main")!.firstElementChild).toBe(section);
    overview = FULL;
    revision = 2;
    await pass(2000);
    expect(screen.getByText("Showing Plaid sandbox data. These banks and transactions are made up.")).toBeTruthy();
    expect(view.container.querySelector("section.banks")).toBe(section);
    expect(view.container.querySelector("main")!.firstElementChild).toBe(section);
    expect(calls("/api/banks")).toHaveLength(1);
  });

  it("has no Banks section for the sample set, with its own note", async () => {
    overview = { ...FULL, dataSet: "sample" };
    const view = await app();
    expect(screen.getByText("Showing sample data. These accounts and transactions are made up.")).toBeTruthy();
    expect(view.container.querySelector("section.banks")).toBeNull();
    expect(calls("/api/banks")).toHaveLength(0);
  });

  it("locks the page on a 401 from the banks", async () => {
    replies["/api/banks"] = () => text("Unauthorized", 401);
    await app();
    expect(screen.getByRole("heading", { name: "Open the link from your terminal" })).toBeTruthy();
  });
});
