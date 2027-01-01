// @vitest-environment jsdom
// AC12: the Banks section.
import type { BankState } from "@finapp/shared/banks";
import type { Overview } from "@finapp/shared/overview";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { BANKS_POLL_MS, requestBanks, useBanks } from "./banks.ts";
import { BankRow, BanksSection } from "./BanksSection.tsx";
import { NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const bank = { id: "1", name: "Platypus", syncedAt: "2026-03-01T12:00:00.000Z", skippedAccounts: 0, error: null, needsSignIn: false };
const state = (fields: Partial<BankState> = {}): BankState => ({ status: "idle", setup: null, linkUrl: null, signInBankId: null, banks: [], error: null, slots: null, ...fields });
const linking = state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" });
const json = (value: unknown) => new Response(JSON.stringify(value));
const text = (body: string, status: number) => new Response(body, { status });

const EMPTY: Overview = {
  revision: 1, dataSet: "sandbox", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], charts: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
};
const FULL: Overview = {
  ...EMPTY, revision: 2,
  accounts: [{ id: "a", name: "Everyday", institution: "Platypus", type: "checking", balanceCents: 1, creditLimitCents: null }],
};

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
let replies: Record<string, () => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers();
  fetchMock.mockReset();
  replies = { "/api/banks": () => json(state()), "/api/chat": () => json({ agent: "claude", status: "idle", messages: [], error: null }) };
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
    window.history.replaceState(null, "", "/account");
    const view = render(<App token={TOKEN} />);
    await pass();
    return view;
  }

  it("shows Banks on an empty page, and keeps it when the first accounts arrive", async () => {
    const view = await app();
    expect(screen.getByRole("heading", { name: "No accounts yet", hidden: true })).toBeTruthy();
    expect(screen.getByText("Connect a bank to see its accounts and transactions.")).toBeTruthy();
    const section = view.container.querySelector("section.banks");
    const page = view.container.querySelector('[data-page="account"]')!;
    expect(page.firstElementChild).toBe(section);
    overview = FULL;
    revision = 2;
    await pass(2000);
    expect(screen.getByText("Showing Plaid sandbox data. These banks and transactions are made up.")).toBeTruthy();
    expect(view.container.querySelector("section.banks")).toBe(section);
    expect(page.firstElementChild).toBe(section);
    // The first load, and one for the new revision.
    expect(calls("/api/banks")).toHaveLength(2);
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

const WARNING = "Needs a new sign-in. Its data won't update until you sign in again.";
const needy = { ...bank, needsSignIn: true };
const other = { ...bank, id: "2", name: "Gingham" };
const renewing = state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/again", signInBankId: "1", banks: [needy, other] });
const signInButton = () => button("Sign in again to Platypus");

describe("signing in again", () => {
  beforeEach(() => {
    replies["/api/banks"] = () => json(state({ banks: [needy, other] }));
  });

  it("shows the status and the button on a marked bank only, before any error", async () => {
    replies["/api/banks"] = () => json(state({ banks: [{ ...needy, error: "Bank trouble." }, other] }));
    await open();
    expect(alerts()).toEqual([WARNING, "Bank trouble."]);
    expect(signInButton().textContent).toBe("Sign in again");
    expect(signInButton().getAttribute("aria-disabled")).toBe("false");
    expect(screen.queryByRole("button", { name: "Sign in again to Gingham" })).toBeNull();
  });

  it("sends the bank id, shows whose sign-in it is, and cancels", async () => {
    replies["/api/banks/sign-in"] = () => { replies["/api/banks"] = () => json(renewing); return json(renewing); };
    replies["/api/banks/cancel"] = () => { replies["/api/banks"] = () => json(state({ banks: [needy] })); return json(state({ banks: [needy] })); };
    const view = await open();
    await click("Sign in again to Platypus");
    expect(calls("/api/banks/sign-in")[0]![1]).toMatchObject({
      method: "POST", body: '{"bankId":"1"}', headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    });
    const block = view.container.querySelector(".bank-link")!;
    expect(block.firstElementChild!.textContent).toBe("Sign in to Platypus on Plaid's page.");
    expect(screen.getByRole("link", { name: "Continue to Plaid" }).getAttribute("href")).toBe(renewing.linkUrl);
    expect(screen.getByText("Finish in the Plaid tab, then come back here.")).toBeTruthy();
    expect(signInButton().getAttribute("aria-disabled")).toBe("true");
    await click("Sign in again to Platypus");
    expect(calls("/api/banks/sign-in")).toHaveLength(1);
    await click("Cancel");
    expect(calls("/api/banks/cancel")).toHaveLength(1);
    expect(screen.queryByRole("link")).toBeNull();
    expect(signInButton()).toBeTruthy();
  });

  it("names no bank in the link block for a new connection", async () => {
    replies["/api/banks"] = () => json(state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x", banks: [needy] }));
    const view = await open();
    expect(view.container.querySelector(".bank-link")!.firstElementChild!.tagName).toBe("A");
    expect(view.container.textContent).not.toContain("on Plaid's page.");
  });

  it("wraps a long bank name in the link block", () => {
    const styles = readFileSync(join(import.meta.dirname, "styles.css"), "utf8");
    const rule = styles.match(/\n\.bank-link p \{([^}]*)\}/)![1];
    expect(rule).toContain("min-width: 0;");
    expect(rule).toContain("overflow-wrap: anywhere;");
  });

  it("does nothing while syncing", async () => {
    replies["/api/banks"] = () => json(state({ status: "syncing", banks: [needy] }));
    await open();
    expect(signInButton().getAttribute("aria-disabled")).toBe("true");
    expect(signInButton().hasAttribute("disabled")).toBe(false);
    await click("Sign in again to Platypus");
    expect(calls("/api/banks/sign-in")).toHaveLength(0);
  });

  it("sends one sign-in while one is on its way", async () => {
    replies["/api/banks/sign-in"] = () => new Promise<Response>(() => {});
    await open();
    await click("Sign in again to Platypus");
    await click("Sign in again to Platypus");
    await click("Connect a bank");
    expect(calls("/api/banks/sign-in")).toHaveLength(1);
    expect(calls("/api/banks/connect")).toHaveLength(0);
  });

  it("has the status but no button while setup is set", async () => {
    replies["/api/banks"] = () => json(state({ setup: "Add the keys.", banks: [needy] }));
    await open();
    expect(alerts()).toEqual([WARNING]);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows a hostile name as text", async () => {
    const name = '"><img src=x onerror=alert(1)>';
    replies["/api/banks"] = () => json(state({ status: "connecting", linkUrl: "https://secure.plaid.com/hl/x", signInBankId: "1", banks: [{ ...needy, name }] }));
    const view = await open();
    expect(button(`Sign in again to ${name}`)).toBeTruthy();
    expect(screen.getByText(`Sign in to ${name} on Plaid's page.`)).toBeTruthy();
    expect(view.container.querySelector("img")).toBeNull();
  });
});

describe("a new revision", () => {
  const section = (revision: number) => <BanksSection token={TOKEN} onLocked={() => {}} revision={revision} />;

  it("loads once per change, and shows a renewal the agent started", async () => {
    replies["/api/banks"] = () => json(state({ banks: [needy, other] }));
    const view = render(section(1));
    await pass();
    view.rerender(section(1));
    await pass();
    expect(calls("/api/banks")).toHaveLength(1);
    replies["/api/banks"] = () => json(renewing);
    view.rerender(section(2));
    await pass();
    expect(calls("/api/banks")).toHaveLength(2);
    expect(screen.getByText("Sign in to Platypus on Plaid's page.")).toBeTruthy();
    view.rerender(section(2));
    await pass();
    expect(calls("/api/banks")).toHaveLength(2);
  });

  it("keeps an action's error", async () => {
    replies["/api/banks"] = () => json(state({ banks: [needy] }));
    replies["/api/banks/sign-in"] = () => text("Couldn't reach Plaid. Try again.", 502);
    const view = render(section(1));
    await pass();
    await click("Sign in again to Platypus");
    view.rerender(section(2));
    await pass();
    expect(calls("/api/banks")).toHaveLength(3);
    expect(alerts()).toEqual(["Couldn't reach Plaid. Try again.", WARNING]);
  });

  it.each(["sign-in", "connect", "cancel"])("does not load while a %s is on its way, so its error is kept", async (action) => {
    replies["/api/banks"] = () => json(action === "cancel" ? renewing : state({ banks: [needy] }));
    let answer!: (reply: Response) => void;
    replies[`/api/banks/${action}`] = () => new Promise<Response>((resolve) => (answer = resolve));
    const view = render(section(1));
    await pass();
    await click({ "sign-in": "Sign in again to Platypus", connect: "Connect a bank", cancel: "Cancel" }[action]!);
    view.rerender(section(2));
    await pass();
    expect(calls("/api/banks")).toHaveLength(1);
    await act(async () => answer(text("Plaid down", 502)));
    await pass();
    expect(alerts()).toContain("Plaid down");
    view.rerender(section(3));
    await pass();
    expect(calls("/api/banks")).toHaveLength(3);
    expect(alerts()).toContain("Plaid down");
  });
});

const HISTORY = "The app asks for up to 730 days of history. This can't be changed later, and older transactions can take a while to arrive.";
const ONCE = "Connecting a bank uses one slot for good. Removing the bank later doesn't give it back.";
const AGAIN_WARNING = "Don't pick a bank that is already connected: it would use a slot and be refused.";
const STAY = "After you sign in at Plaid, don't press Cancel or stop the app until the bank appears here.";
const LIMIT = "Plaid will refuse another bank unless you have upgraded your plan.";
const counted = (used: number, fields: Partial<BankState> = {}) => state({ slots: { used, limit: 10 }, ...fields });
const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST").map(([url]) => url);

describe("the slot count", () => {
  it.each([0, 9])("shows %s of 10 without the limit warning", async (used) => {
    replies["/api/banks"] = () => json(counted(used));
    await open();
    expect(screen.getByText(`${used} of 10 connection slots used.`)).toBeTruthy();
    expect(screen.queryByText(LIMIT)).toBeNull();
  });

  it.each([10, 11])("warns at %s, and still offers to connect", async (used) => {
    replies["/api/banks"] = () => json(counted(used));
    await open();
    expect(screen.getByText(`${used} of 10 connection slots used.`)).toBeTruthy();
    expect(screen.getByText(LIMIT)).toBeTruthy();
    await click("Connect a bank");
    expect(button("Use a slot and continue")).toBeTruthy();
  });

  it("is hidden while the banks need setup", async () => {
    replies["/api/banks"] = () => json(counted(3, { setup: "Add the keys." }));
    const view = await open();
    expect(screen.getByText("Add the keys.")).toBeTruthy();
    expect(view.container.textContent).not.toContain("connection slots");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("the warning before a slot is used", () => {
  beforeEach(() => {
    replies["/api/banks"] = () => json(counted(0));
    replies["/api/banks/connect"] = () => json(counted(0, { status: "connecting", linkUrl: "https://secure.plaid.com/hl/x" }));
  });

  it("opens with the three sentences, sends nothing, and takes focus", async () => {
    await open();
    await click("Connect a bank");
    for (const sentence of [ONCE, AGAIN_WARNING, HISTORY]) expect(screen.getByText(sentence)).toBeTruthy();
    expect(posts()).toEqual([]);
    const block = screen.getByRole("group", { name: "Before you connect" });
    expect(block.contains(document.activeElement)).toBe(true);
    expect(button("Not now")).toBeTruthy();
  });

  it("sends exactly one request after Use a slot and continue, also on a double click", async () => {
    await open();
    await click("Connect a bank");
    const go = button("Use a slot and continue");
    fireEvent.click(go);
    fireEvent.click(go);
    await pass();
    expect(posts()).toEqual(["/api/banks/connect"]);
    expect(screen.queryByText(ONCE)).toBeNull();
    expect(document.activeElement).toBe(button("Connect a bank"));
    expect(screen.getByRole("link", { name: "Continue to Plaid" })).toBeTruthy();
    expect(screen.getByText(STAY)).toBeTruthy();
  });

  it("closes on Not now, focusing Connect a bank, with no request", async () => {
    await open();
    await click("Connect a bank");
    await click("Not now");
    expect(screen.queryByText(ONCE)).toBeNull();
    expect(document.activeElement).toBe(button("Connect a bank"));
    expect(posts()).toEqual([]);
  });

  it("closes when a sync is started", async () => {
    replies["/api/banks"] = () => json(counted(1, { banks: [bank] }));
    replies["/api/banks/sync"] = () => json(counted(1, { banks: [bank] }));
    await open();
    await click("Connect a bank");
    await click("Sync");
    expect(screen.queryByText(ONCE)).toBeNull();
    expect(posts()).toEqual(["/api/banks/sync"]);
  });

  it("is hidden once the app is no longer idle", async () => {
    let now = counted(0);
    replies["/api/banks"] = () => json(now);
    const view = render(<BanksSection token={TOKEN} onLocked={() => {}} revision={1} />);
    await pass();
    await click("Connect a bank");
    now = counted(0, { status: "syncing" });
    view.rerender(<BanksSection token={TOKEN} onLocked={() => {}} revision={2} />);
    await pass();
    expect(screen.queryByText(ONCE)).toBeNull();
  });

  it("is not needed to sign in again, and a renewal has no stay warning", async () => {
    replies["/api/banks"] = () => json(counted(1, { banks: [needy] }));
    replies["/api/banks/sign-in"] = () =>
      json(counted(1, { banks: [needy], status: "connecting", linkUrl: "https://secure.plaid.com/hl/again", signInBankId: "1" }));
    await open();
    await click("Sign in again to Platypus");
    expect(posts()).toEqual(["/api/banks/sign-in"]);
    expect(screen.queryByText(ONCE)).toBeNull();
    expect(screen.getByText("Sign in to Platypus on Plaid's page.")).toBeTruthy();
    expect(screen.queryByText(STAY)).toBeNull();
  });

  it("is not there in the sandbox, which connects at once", async () => {
    replies["/api/banks"] = () => json(state());
    replies["/api/banks/connect"] = () => json(linking);
    const view = await open();
    await click("Connect a bank");
    expect(posts()).toEqual(["/api/banks/connect"]);
    expect(screen.queryByText(ONCE)).toBeNull();
    expect(screen.queryByText(STAY)).toBeNull();
    expect(view.container.textContent).not.toContain("slot");
  });
});

describe("the production dashboard", () => {
  let overview: Overview;
  beforeEach(() => {
    overview = { ...EMPTY, dataSet: "production" };
    replies["/api/banks"] = () => json(counted(0));
    replies["/api/overview"] = () => json(overview);
    replies["/api/revision"] = () => json({ revision: 1 });
  });
  async function app() {
    window.history.replaceState(null, "", "/account");
    const view = render(<App token={TOKEN} />);
    await pass();
    return view;
  }

  it("shows Banks and asks to connect one on an empty page", async () => {
    await app();
    expect(screen.getByRole("heading", { name: "Banks" })).toBeTruthy();
    expect(screen.getByText("Connect a bank to see its accounts and transactions.")).toBeTruthy();
    expect(screen.getByText("0 of 10 connection slots used.")).toBeTruthy();
  });

  it.each([["a", "a bank's"], ["import-account-1234", "an imported"]])("calls the data real with %s account id, never made up", async (id) => {
    overview = { ...FULL, dataSet: "production", accounts: [{ ...FULL.accounts[0]!, id }] };
    const view = await app();
    expect(screen.getByText("Showing your real accounts and transactions.")).toBeTruthy();
    expect(view.container.textContent).not.toContain("made up");
  });
});
