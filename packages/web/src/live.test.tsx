// @vitest-environment jsdom
// AC10: the dashboard notices changes made elsewhere.
import type { Overview, OverviewChart } from "@finapp/shared/overview";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { loadRevision } from "./load.ts";
import { withIdleChat } from "./chat-stub.ts";

const TOKEN = "ab".repeat(32);

const chart = (id: string, title: string): OverviewChart => ({
  id,
  spec: { title, type: "bar", show: ["out"], groupBy: "month", months: 12 },
  data: { months: { from: "2026-12", to: "2026-12" }, points: [{ name: "2026-12", cents: [100] }], rest: null },
});

const overview = (revision: number, charts: OverviewChart[] = []): Overview => ({
  dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports",
  revision,
  charts,
  accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
  transactions: [{
    id: "t1", accountId: "chk", date: "2026-12-01", amountCents: -100, description: "SHOP", merchant: "Shop",
    pending: false, pendingTransactionId: null, receipt: null, category: "dining",
  }],
  categories: [],
  cashFlow: [{ month: "2026-12", inCents: 0, outCents: 100, netCents: -100 }],
  spending: [],
  rules: [],
  ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
  forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
});

/** What the server answers now; a test changes these. */
let current: Overview;
let revision: () => Response;
let posted: () => Response;
let hidden = false;

const json = (value: unknown) => new Response(JSON.stringify(value));
const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path).length;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 12));
  current = overview(1);
  revision = () => json({ revision: current.revision });
  posted = () => json(current);
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => {
    if (init.method === "POST") return posted();
    return url === "/api/revision" ? revision() : json(current);
  });
  vi.stubGlobal("fetch", withIdleChat(fetchMock));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function open() {
  window.history.replaceState(null, "", "/analysis");
  const view = render(<App token={TOKEN} />);
  await wait(0);
  screen.getByRole("heading", { level: 2, name: "Transactions" });
  return view;
}
const shows = (title: string) => screen.queryByRole("img", { name: title }) !== null;

describe("loadRevision", () => {
  const load = () => loadRevision(TOKEN, new AbortController().signal);

  it("sends the token and reads the number", async () => {
    current = overview(7);
    expect(await load()).toBe(7);
    expect(fetchMock.mock.calls[0]![1].headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it("gives locked for 401 and null for anything else, never rejecting", async () => {
    revision = () => new Response("Unauthorized", { status: 401 });
    expect(await load()).toBe("locked");
    for (const reply of [() => new Response("x", { status: 500 }), () => new Response("not json"), () => json({ revision: "2" })]) {
      revision = reply;
      expect(await load()).toBeNull();
    }
    revision = () => {
      throw new TypeError("offline");
    };
    expect(await load()).toBeNull();
  });
});

describe("live updates", () => {
  it("shows a new chart without a reload, keeping the search text", async () => {
    await open();
    const search = screen.getByRole("searchbox") as HTMLInputElement;
    fireEvent.change(search, { target: { value: "shop" } });
    search.focus();
    await wait(1900);
    expect(calls("/api/revision")).toBe(0);
    current = overview(2, [chart("c1", "New chart")]);
    await wait(200);
    expect(shows("New chart")).toBe(true);
    expect(search.value).toBe("shop");
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole("searchbox")).toBe(search);
  });

  it("loads no overview while the revision is the same, checking every 2 seconds", async () => {
    await open();
    await wait(6100);
    expect(calls("/api/revision")).toBe(3);
    expect(calls("/api/overview")).toBe(1);
  });

  it("waits for a slow check to finish before timing the next", async () => {
    await open();
    let finish: (reply: Response) => void = () => {};
    fetchMock.mockImplementation(() => new Promise<Response>((done) => { finish = done; }));
    await wait(10_000);
    expect(calls("/api/revision")).toBe(1);
    await act(async () => finish(json({ revision: 1 })));
    await wait(1900);
    expect(calls("/api/revision")).toBe(1);
    await wait(200);
    expect(calls("/api/revision")).toBe(2);
  });

  it("sends nothing while the page is hidden", async () => {
    await open();
    hidden = true;
    await wait(10_000);
    expect(calls("/api/revision")).toBe(0);
    hidden = false;
    await wait(2100);
    expect(calls("/api/revision")).toBe(1);
  });

  it("keeps the page after a failed check and recovers", async () => {
    await open();
    revision = () => {
      throw new TypeError("offline");
    };
    await wait(4100);
    screen.getByRole("heading", { level: 2, name: "Transactions" });
    current = overview(2, [chart("c1", "Back")]);
    revision = () => json({ revision: 2 });
    await wait(2000);
    expect(shows("Back")).toBe(true);
  });

  it("tries again when the overview fails to load", async () => {
    await open();
    const good = fetchMock.getMockImplementation()!;
    current = overview(2, [chart("c1", "Later")]);
    fetchMock.mockImplementation(async (url, init) => (url === "/api/overview" ? new Response("broken", { status: 500 }) : good(url, init)));
    await wait(2100);
    expect(shows("Later")).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
    fetchMock.mockImplementation(good);
    await wait(2000);
    expect(shows("Later")).toBe(true);
  });

  it("shows the locked page on 401 and stops", async () => {
    await open();
    revision = () => new Response("Unauthorized", { status: 401 });
    await wait(2100);
    screen.getByRole("heading", { name: "Open the link from your terminal" });
    await wait(10_000);
    expect(calls("/api/revision")).toBe(1);
  });

  it("shows the locked page when the overview says 401", async () => {
    await open();
    const good = fetchMock.getMockImplementation()!;
    current = overview(2);
    fetchMock.mockImplementation(async (url, init) => (url === "/api/overview" ? new Response("Unauthorized", { status: 401 }) : good(url, init)));
    await wait(2100);
    screen.getByRole("heading", { name: "Open the link from your terminal" });
  });

  it("ignores an overview older than the one shown", async () => {
    current = overview(5, [chart("c1", "Newest")]);
    await open();
    current = overview(4, [chart("c2", "Stale")]);
    await wait(2100);
    expect(calls("/api/overview")).toBe(2);
    expect(shows("Newest")).toBe(true);
    expect(shows("Stale")).toBe(false);
  });

  it("ignores an older overview returned by a change", async () => {
    current = overview(5, [chart("c1", "Newest")]);
    await open();
    posted = () => json(overview(4, []));
    fireEvent.click(screen.getByRole("button", { name: "Remove chart Newest" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove chart" }));
    await wait(0);
    expect(shows("Newest")).toBe(true);
  });

  it("stops checking when unmounted and aborts the request", async () => {
    const view = await open();
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementation((_url, init) => {
      signal = init.signal!;
      return new Promise<Response>(() => {});
    });
    await wait(2100);
    view.unmount();
    expect(signal!.aborted).toBe(true);
    await wait(10_000);
    expect(calls("/api/revision")).toBe(1);
  });

  it("stops the timer when unmounted between checks", async () => {
    const view = await open();
    view.unmount();
    await wait(10_000);
    expect(calls("/api/revision")).toBe(0);
  });

  it("checks nothing without a token", async () => {
    render(<App token={null} />);
    await wait(10_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
