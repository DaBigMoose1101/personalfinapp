// @vitest-environment jsdom
// AC14: the Email section.
import type { EmailInbox, EmailState } from "@finapp/shared/email";
import type { Overview } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { EMAIL_POLL_MS, requestEmail, useEmail } from "./email.ts";
import { ConnectForm, EmailSection, InboxRow } from "./EmailSection.tsx";
import { formatDateTime } from "./format.ts";
import { NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const NOTE = "Connect a separate address that you use only for receipts, not your personal inbox. The agent can read every message in it.";
const PROVIDERS_NOTE = "What it reads is sent to Anthropic (Claude) or Google (Gemini).";
const inbox = (more: Partial<EmailInbox> = {}): EmailInbox =>
  ({ id: "i1", name: "Gmail", provider: "gmail", address: "r@example.com", status: "ok", checkedAt: "2026-03-01T12:00:00.000Z", ...more });
const state = (more: Partial<EmailState> = {}): EmailState => ({ sample: false, checking: false, setup: null, inboxes: [], ...more });
const json = (value: unknown) => new Response(JSON.stringify(value));
const text = (body: string, status: number) => new Response(body, { status });

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
let replies: Record<string, () => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers();
  fetchMock.mockReset();
  replies = { "/api/email": () => json(state()) };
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
  const view = render(<EmailSection token={TOKEN} onLocked={onLocked} />);
  await pass();
  return view;
}
const button = (name: string) => screen.getByRole("button", { name });
const click = async (name: string) => { fireEvent.click(button(name)); await pass(); };
const alerts = () => screen.queryAllByRole("alert").map((e) => e.textContent);
const address = () => screen.getByLabelText("Email address") as HTMLInputElement;
const password = () => screen.getByLabelText("App password") as HTMLInputElement;
const fill = (a: string, p: string) => {
  fireEvent.change(address(), { target: { value: a } });
  fireEvent.change(password(), { target: { value: p } });
};

describe("requestEmail", () => {
  const signal = new AbortController().signal;
  it("GETs, and POSTs a body", async () => {
    await expect(requestEmail(TOKEN, "/api/email", signal)).resolves.toEqual({ status: "ok", email: state() });
    replies["/api/email/check"] = () => json(state());
    await requestEmail(TOKEN, "/api/email/check", signal, "{}");
    expect(calls("/api/email")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
    expect(calls("/api/email")[0]![1].method ?? "GET").toBe("GET");
    expect(calls("/api/email/check")[0]![1]).toMatchObject({ method: "POST", body: "{}", headers: { "Content-Type": "application/json" } });
  });
  it("names 401, other errors and no server", async () => {
    replies["/api/email"] = () => text("Unauthorized", 401);
    await expect(requestEmail(TOKEN, "/api/email", signal)).resolves.toEqual({ status: "locked" });
    replies["/api/email"] = () => text("nope", 409);
    await expect(requestEmail(TOKEN, "/api/email", signal)).resolves.toEqual({ status: "error", message: "nope" });
    await expect(requestEmail(TOKEN, "/api/nowhere", signal)).resolves.toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("useEmail", () => {
  async function hook(onLocked = () => {}) {
    const view = renderHook(({ revision }) => useEmail(TOKEN, onLocked, revision), { initialProps: { revision: 1 } });
    await pass();
    return view;
  }
  it("polls only while checking", async () => {
    replies["/api/email"] = () => json(state({ checking: true }));
    const view = await hook();
    expect(calls("/api/email")).toHaveLength(1);
    replies["/api/email"] = () => json(state());
    await pass(EMAIL_POLL_MS);
    expect(calls("/api/email")).toHaveLength(2);
    await pass(EMAIL_POLL_MS * 3);
    expect(calls("/api/email")).toHaveLength(2);
    expect(view.result.current.email?.checking).toBe(false);
  });
  it("loads again when the revision changes", async () => {
    const view = await hook();
    view.rerender({ revision: 1 });
    await pass();
    expect(calls("/api/email")).toHaveLength(1);
    view.rerender({ revision: 2 });
    await pass();
    expect(calls("/api/email")).toHaveLength(2);
  });
  it("retries a failed load, and locks on 401", async () => {
    replies["/api/email"] = () => text("broken", 500);
    const locked = vi.fn();
    const view = await hook(locked);
    expect(view.result.current.problem).toBe("broken");
    replies["/api/email"] = () => json(state());
    await pass(EMAIL_POLL_MS);
    expect(view.result.current.problem).toBeNull();
    replies["/api/email"] = () => text("Unauthorized", 401);
    view.rerender({ revision: 2 });
    await pass();
    await pass(EMAIL_POLL_MS * 2);
    expect(locked).toHaveBeenCalledTimes(1);
    expect(calls("/api/email")).toHaveLength(3);
  });
  it("runs one action at a time and keeps its error", async () => {
    let finish: (r: Response) => void = () => {};
    replies["/api/email/connect"] = () => new Promise<Response>((done) => (finish = done));
    const view = await hook();
    const fields = { provider: "gmail" as const, address: "a@b.example", password: "pw" };
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    await act(async () => { first = view.result.current.connect(fields); });
    expect(view.result.current.busy).toBe(true);
    await act(async () => { second = view.result.current.connect(fields); view.result.current.check(); view.result.current.remove("i1"); });
    await expect(second).resolves.toBe(false);
    expect(fetchMock.mock.calls.filter(([, init]) => init.method === "POST")).toHaveLength(1);
    expect(JSON.parse(calls("/api/email/connect")[0]![1].body as string)).toEqual(fields);
    await act(async () => { finish(text("refused", 502)); await first; });
    await expect(first).resolves.toBe(false);
    await pass();
    expect(view.result.current).toMatchObject({ problem: "refused", busy: false });
    expect(calls("/api/email")).toHaveLength(2);
  });
  it("sends check and remove", async () => {
    replies["/api/email/check"] = () => json(state());
    replies["/api/email/remove"] = () => json(state());
    const view = await hook();
    await act(async () => { view.result.current.check(); });
    await pass();
    await act(async () => { view.result.current.remove("i9"); });
    await pass();
    expect(calls("/api/email/check")[0]![1]).toMatchObject({ method: "POST", body: "{}" });
    expect(calls("/api/email/remove")[0]![1]).toMatchObject({ method: "POST", body: '{"inboxId":"i9"}' });
  });
});

describe("InboxRow", () => {
  it.each([
    ["unchecked", "Not checked yet"],
    ["ok", "Working"],
    ["refused", "Sign-in refused. Connect it again with a new app password."],
    ["unreachable", "Couldn't reach the provider"],
  ] as const)("says %s in words", (status, words) => {
    render(<ul><InboxRow inbox={inbox({ status, checkedAt: status === "unchecked" ? null : "2026-03-01T12:00:00.000Z" })} /></ul>);
    screen.getByText(words);
    screen.getByText(status === "unchecked" ? "Never checked" : `Last checked ${formatDateTime("2026-03-01T12:00:00.000Z")}`);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows an address as text, never HTML", () => {
    const hostile = '<img src=x onerror="x()">@example.com';
    const { container } = render(<ul><InboxRow inbox={inbox({ address: hostile })} /></ul>);
    screen.getByText(hostile);
    expect(container.querySelector("img")).toBeNull();
  });
  it("removes only after confirming, and says to revoke the password", () => {
    const remove = vi.fn();
    render(<ul><InboxRow inbox={inbox()} onRemove={remove} /></ul>);
    fireEvent.click(button("Remove Gmail"));
    expect(remove).not.toHaveBeenCalled();
    expect(within(screen.getByRole("group")).getByText("Remove this inbox from the app? Also revoke the app password at your email provider.")).toBeTruthy();
    fireEvent.click(button("Keep it"));
    expect(screen.queryByRole("group")).toBeNull();
    fireEvent.click(button("Remove Gmail"));
    fireEvent.click(button("Remove inbox"));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("removing (round 1)", () => {
  it("keeps the two choices apart, and moves focus with the confirmation", () => {
    render(<ul><InboxRow inbox={inbox()} onRemove={vi.fn()} /></ul>);
    fireEvent.click(button("Remove Gmail"));
    const actions = button("Remove inbox").parentElement!;
    expect(actions.className).toBe("bank-actions");
    expect(button("Keep it").parentElement).toBe(actions);
    expect(document.activeElement).toBe(button("Keep it"));
    fireEvent.click(button("Keep it"));
    expect(document.activeElement).toBe(button("Remove Gmail"));
  });
  it("takes no focus before anything is pressed", () => {
    render(<ul><InboxRow inbox={inbox()} onRemove={vi.fn()} /></ul>);
    expect(document.activeElement).toBe(document.body);
  });
  it("stays open and says it can't yet while busy", () => {
    const remove = vi.fn();
    const view = render(<ul><InboxRow inbox={inbox()} onRemove={remove} busy /></ul>);
    fireEvent.click(button("Remove Gmail"));
    expect(button("Remove inbox").getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button("Remove inbox"));
    expect(remove).not.toHaveBeenCalled();
    screen.getByRole("group");
    view.rerender(<ul><InboxRow inbox={inbox()} onRemove={remove} busy={false} /></ul>);
    expect(button("Remove inbox").getAttribute("aria-disabled")).toBe("false");
    fireEvent.click(button("Remove inbox"));
    expect(remove).toHaveBeenCalledTimes(1);
  });
  it("is not lost during a pending connect, and then moves focus to the heading", async () => {
    replies["/api/email"] = () => json(state({ inboxes: [inbox()] }));
    await open();
    let finish: (r: Response) => void = () => {};
    replies["/api/email/connect"] = () => new Promise<Response>((done) => (finish = done));
    replies["/api/email/remove"] = () => json(state());
    fill("b@example.com", "pw");
    await click("Connect");
    await click("Remove Gmail");
    await click("Remove inbox");
    expect(calls("/api/email/remove")).toHaveLength(0);
    screen.getByRole("group");
    await act(async () => { finish(json(state({ inboxes: [inbox()] }))); });
    await pass();
    replies["/api/email"] = () => json(state());
    await click("Remove inbox");
    expect(calls("/api/email/remove")).toHaveLength(1);
    const heading = screen.getByRole("heading", { name: "Email" });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(heading);
  });
});

describe("ConnectForm", () => {
  it("lists the providers and asks for an app password that isn't remembered", () => {
    render(<ConnectForm busy={false} onConnect={vi.fn()} />);
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Gmail", "iCloud", "Yahoo", "Fastmail"]);
    expect(password().type).toBe("password");
    expect(password().getAttribute("autocomplete")).toBe("off");
    screen.getByText("Use an app password made at your email provider, not your normal password.");
  });
  it("clears the fields only after success, and stores nothing", async () => {
    const connect = vi.fn(async () => false);
    render(<ConnectForm busy={false} onConnect={connect} />);
    await click("Connect");
    expect(connect).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Provider"), { target: { value: "yahoo" } });
    fill("a@b.example", "abcd efgh");
    await click("Connect");
    expect(connect).toHaveBeenCalledWith({ provider: "yahoo", address: "a@b.example", password: "abcd efgh" });
    expect(password().value).toBe("abcd efgh");
    connect.mockResolvedValue(true);
    await click("Connect");
    expect(password().value).toBe("");
    expect(address().value).toBe("");
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }, window.location.href])).not.toContain("abcd");
  });
  it("does nothing while busy", async () => {
    const connect = vi.fn(async () => true);
    render(<ConnectForm busy onConnect={connect} />);
    fill("a@b.example", "pw");
    await click("Connect");
    expect(connect).not.toHaveBeenCalled();
    expect(button("Connect").getAttribute("aria-disabled")).toBe("true");
  });
});

describe("EmailSection", () => {
  it("shows the notes and the form, then connects", async () => {
    await open();
    screen.getByRole("heading", { name: "Email" });
    screen.getByText(NOTE);
    screen.getByText(PROVIDERS_NOTE);
    expect(screen.queryByRole("button", { name: "Check" })).toBeNull();
    replies["/api/email/connect"] = () => json(state({ inboxes: [inbox()] }));
    fill("r@example.com", "pw");
    await click("Connect");
    screen.getByText("r@example.com");
    expect(password().value).toBe("");
  });
  it("shows a failed connect and keeps the password", async () => {
    await open();
    replies["/api/email/connect"] = () => text("The email provider refused the sign-in. Check the address and app password.", 502);
    fill("r@example.com", "pw");
    await click("Connect");
    expect(alerts()).toEqual(["The email provider refused the sign-in. Check the address and app password."]);
    expect(password().value).toBe("pw");
  });
  it("checks, showing it is working, and removes", async () => {
    replies["/api/email"] = () => json(state({ inboxes: [inbox()] }));
    await open();
    replies["/api/email/check"] = () => json(state({ inboxes: [inbox()], checking: true }));
    replies["/api/email"] = () => json(state({ inboxes: [inbox()], checking: true }));
    await click("Check");
    screen.getByRole("status");
    expect(button("Check").getAttribute("aria-disabled")).toBe("true");
    await click("Check");
    expect(calls("/api/email/check")).toHaveLength(1);
    replies["/api/email/remove"] = () => json(state());
    replies["/api/email"] = () => json(state());
    await click("Remove Gmail");
    await click("Remove inbox");
    expect(calls("/api/email/remove")[0]![1].body).toBe('{"inboxId":"i1"}');
    expect(screen.queryByText("r@example.com")).toBeNull();
  });
  it("shows the made-up inbox and a note instead of the form in sample mode", async () => {
    replies["/api/email"] = () => json(state({ sample: true, inboxes: [inbox({ address: "receipts@example.com" })] }));
    await open();
    screen.getByText("receipts@example.com");
    screen.getByText("Sample mode shows a made-up inbox. Start the app with your real banks or the Plaid sandbox to connect yours.");
    expect(screen.queryByLabelText("App password")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Gmail" })).toBeNull();
    button("Check");
  });
  it("shows a setup problem without the form or Remove", async () => {
    replies["/api/email"] = () => json(state({ setup: "Run chmod 600 on it." }));
    await open();
    screen.getByText("Run chmod 600 on it.");
    expect(screen.queryByLabelText("App password")).toBeNull();
  });
});

describe("the dashboard", () => {
  const EMPTY: Overview = {
    revision: 1, dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/x", accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], charts: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
  };
  it("shows Email even with no accounts", async () => {
    replies["/api/overview"] = () => json(EMPTY);
    window.history.replaceState(null, "", "/account");
    render(<App token={TOKEN} />);
    await pass();
    await pass();
    screen.getByRole("heading", { name: "No accounts yet", hidden: true });
    screen.getByRole("heading", { name: "Email" });
  });
});
