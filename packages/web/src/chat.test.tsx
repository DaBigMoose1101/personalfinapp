// @vitest-environment jsdom
// AC13: the chat in the dashboard.
import type { ChatState } from "@finapp/shared/chat";
import type { Overview } from "@finapp/shared/overview";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.tsx";
import { CHAT_POLL_MS, CHAT_RETRY_MS, requestChat, useChat } from "./chat.ts";
import { ChatLog, ChatSection, TOOL_PHRASES } from "./ChatSection.tsx";
import { NOT_RUNNING } from "./load.ts";

const TOKEN = "ab".repeat(32);
const state = (fields: Partial<ChatState> = {}): ChatState => ({ agent: "claude", status: "idle", messages: [], error: null, ...fields });
const working = state({ status: "working", messages: [{ role: "user", text: "q" }] });
const json = (value: unknown) => new Response(JSON.stringify(value));

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
/** What each path answers with next. */
let replies: Record<string, () => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("scrollTo", vi.fn());
  vi.useFakeTimers();
  fetchMock.mockReset();
  replies = { "/api/chat": () => json(state()) };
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
  const view = render(<ChatSection token={TOKEN} onLocked={onLocked} />);
  await pass();
  return view;
}
const box = () => screen.getByRole("textbox", { name: "Your message" }) as HTMLTextAreaElement;
const sendButton = () => screen.getByRole("button", { name: "Send" });
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const press = async (options: object = {}) => {
  const notPrevented = fireEvent.keyDown(box(), { key: "Enter", ...options });
  await pass();
  return !notPrevented;
};

describe("requestChat", () => {
  const signal = new AbortController().signal;
  it("GETs with the token, and POSTs JSON", async () => {
    replies["/api/chat/send"] = () => json(state());
    await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "ok", chat: state() });
    await requestChat(TOKEN, "/api/chat/send", { text: "hi", agent: "claude" }, signal);
    expect(calls("/api/chat")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
    expect(calls("/api/chat")[0]![1].method ?? "GET").toBe("GET");
    expect(calls("/api/chat/send")[0]![1]).toMatchObject({
      method: "POST", body: '{"text":"hi","agent":"claude"}',
      headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    });
  });

  it("names 401, other errors and no server", async () => {
    replies["/api/chat"] = () => new Response("Unauthorized", { status: 401 });
    await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "locked" });
    replies["/api/chat"] = () => new Response("busy", { status: 409 });
    await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "error", message: "busy" });
    await expect(requestChat(TOKEN, "/api/none", undefined, signal)).resolves.toEqual({ status: "error", message: NOT_RUNNING });
  });
});

describe("useChat", () => {
  it("makes no request without a token", async () => {
    const hook = renderHook(() => useChat(null, () => {}));
    await pass(10_000);
    await expect(hook.result.current.send("x", "claude")).resolves.toBe(false);
    act(() => { hook.result.current.stop(); hook.result.current.reset(); });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("loads once and does not poll while idle", async () => {
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass(10_000);
    expect(calls("/api/chat")).toHaveLength(1);
    expect(hook.result.current.chat).toEqual(state());
  });

  it("polls 500 ms after each reply only while working", async () => {
    replies["/api/chat"] = () => json(working);
    renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    await pass(CHAT_POLL_MS - 1);
    expect(calls("/api/chat")).toHaveLength(1);
    expect(CHAT_POLL_MS).toBe(500);
    await pass(1);
    expect(calls("/api/chat")).toHaveLength(2);
    replies["/api/chat"] = () => json(state());
    await pass(CHAT_POLL_MS);
    await pass(10_000);
    expect(calls("/api/chat")).toHaveLength(3);
  });

  it("retries every 2 seconds after a failure, and recovers", async () => {
    replies["/api/chat"] = () => new Response("Internal error", { status: 500 });
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    expect(hook.result.current.problem).toBe("Internal error");
    await pass(CHAT_RETRY_MS - 1);
    expect(calls("/api/chat")).toHaveLength(1);
    expect(CHAT_RETRY_MS).toBe(2000);
    await pass(1);
    expect(calls("/api/chat")).toHaveLength(2);
    replies["/api/chat"] = () => json(state());
    await pass(CHAT_RETRY_MS);
    expect(hook.result.current.problem).toBeNull();
    await pass(10_000);
    expect(calls("/api/chat")).toHaveLength(3);
  });

  it("calls onLocked on 401 and stops", async () => {
    replies["/api/chat"] = () => new Response("Unauthorized", { status: 401 });
    const onLocked = vi.fn();
    renderHook(() => useChat(TOKEN, onLocked));
    await pass(10_000);
    expect(onLocked).toHaveBeenCalledTimes(1);
    expect(calls("/api/chat")).toHaveLength(1);
  });

  it("never lets an older reply replace a newer one", async () => {
    let late!: (r: Response) => void;
    replies["/api/chat"] = () => new Promise<Response>((done) => (late = done));
    replies["/api/chat/send"] = () => json(working);
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    await act(async () => { await hook.result.current.send("q", "claude"); });
    await act(async () => { late(json(state())); });
    await pass();
    expect(hook.result.current.chat).toEqual(working);
  });

  it("sends one message at a time", async () => {
    replies["/api/chat/send"] = () => new Promise<Response>(() => {});
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    act(() => { void hook.result.current.send("a", "claude"); });
    await expect(hook.result.current.send("b", "claude")).resolves.toBe(false);
    expect(calls("/api/chat/send")).toHaveLength(1);
  });

  it("stops its timers and requests on unmount", async () => {
    replies["/api/chat"] = () => json(working);
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    const { signal } = calls("/api/chat")[0]![1];
    hook.unmount();
    expect(signal!.aborted).toBe(true);
    await pass(10_000);
    expect(calls("/api/chat")).toHaveLength(1);
  });
});

/** A reply the test gives later. */
function held() {
  let reply!: (value: Response) => void;
  const promise = new Promise<Response>((done) => (reply = done));
  return { promise, reply };
}

describe("useChat: replies and timers", () => {
  /** A request that never answers, and fails when it is aborted, as fetch does. */
  const pending = (init: RequestInit) =>
    new Promise<Response>((_done, fail) => init.signal!.addEventListener("abort", () => fail(new DOMException("aborted", "AbortError"))));

  it.each(["load", "send", "stop", "reset"] as const)("makes nothing more after unmount with a %s in flight", async (what) => {
    if (what === "load") fetchMock.mockImplementation((_url, init) => pending(init));
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    if (what !== "load") {
      fetchMock.mockImplementation((_url, init) => pending(init));
      act(() => {
        if (what === "send") void hook.result.current.send("q", "claude");
        else hook.result.current[what]();
      });
    }
    hook.unmount();
    await pass();
    const made = fetchMock.mock.calls.length;
    await pass(20_000);
    expect(fetchMock.mock.calls.length).toBe(made);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not retry a load that was aborted by unmounting", async () => {
    fetchMock.mockImplementation((_url, init) => pending(init));
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    hook.unmount();
    await pass(20_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["send", "stop", "reset"] as const)("ignores a %s reply that is older than an applied poll", async (what) => {
    const path = { send: "/api/chat/send", stop: "/api/chat/stop", reset: "/api/chat/new" }[what];
    replies["/api/chat"] = () => json(working);
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    const earlierPoll = held();
    replies["/api/chat"] = () => earlierPoll.promise;
    await pass(CHAT_POLL_MS);
    const post = held();
    replies[path] = () => post.promise;
    let sent: Promise<boolean> | undefined;
    act(() => {
      if (what === "send") sent = hook.result.current.send("q", "claude");
      else hook.result.current[what]();
    });
    const newest = state({ messages: [{ role: "agent", text: "newest" }] });
    replies["/api/chat"] = () => json(newest);
    await act(async () => { earlierPoll.reply(json(working)); });
    await pass(CHAT_POLL_MS);
    expect(hook.result.current.chat).toEqual(newest);
    await act(async () => { post.reply(json(working)); });
    await pass();
    expect(hook.result.current.chat).toEqual(newest);
    if (sent) await expect(sent).resolves.toBe(true);
  });

  it("retries 2 seconds after a failed send, also when idle", async () => {
    replies["/api/chat/send"] = () => new Response("busy", { status: 409 });
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    await act(async () => { await expect(hook.result.current.send("q", "claude")).resolves.toBe(false); });
    expect(hook.result.current.problem).toBe("busy");
    await pass(CHAT_RETRY_MS - 1);
    expect(calls("/api/chat")).toHaveLength(1);
    await pass(1);
    expect(calls("/api/chat")).toHaveLength(2);
    expect(hook.result.current.problem).toBeNull();
    await pass(20_000);
    expect(calls("/api/chat")).toHaveLength(2);
  });

  it("drops a pending retry once an idle reply is applied", async () => {
    replies["/api/chat/send"] = () => new Response("busy", { status: 409 });
    replies["/api/chat/stop"] = () => json(state());
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    await act(async () => { await hook.result.current.send("q", "claude"); });
    act(() => { hook.result.current.stop(); });
    await pass();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("ChatSection: typing and focus", () => {
  it("shows Stop after a send is refused because another tab is working", async () => {
    replies["/api/chat/send"] = () => new Response("Claude is still answering. Wait, or press Stop.", { status: 409 });
    await open();
    replies["/api/chat"] = () => json(working);
    type("q");
    await press();
    await pass(CHAT_RETRY_MS);
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
    expect(box().value).toBe("q");
  });

  it("keeps what was typed while the send was in flight", async () => {
    const post = held();
    replies["/api/chat/send"] = () => post.promise;
    await open();
    type("first");
    await press();
    type("first and more");
    await act(async () => { post.reply(json(state())); });
    await pass();
    expect(box().value).toBe("first and more");
  });

  it.each(["Stop", "New chat"])("moves focus to the box after %s", async (name) => {
    replies["/api/chat"] = () => json(working);
    replies["/api/chat/stop"] = () => json(state({ messages: working.messages }));
    replies["/api/chat/new"] = () => json(state());
    await open();
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
    expect(document.activeElement).toBe(box());
    await pass();
    expect(document.activeElement).toBe(box());
  });

  it("moves focus to the box when Stop goes away while focused", async () => {
    replies["/api/chat"] = () => json(working);
    await open();
    screen.getByRole("button", { name: "Stop" }).focus();
    replies["/api/chat"] = () => json(state({ status: "working", messages: [...working.messages, { role: "agent", text: "more" }] }));
    await pass(CHAT_POLL_MS);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Stop" }));
    replies["/api/chat"] = () => json(state({ messages: working.messages }));
    await pass(CHAT_POLL_MS);
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(document.activeElement).toBe(box());
  });

  it("leaves focus alone when an answer ends and Stop was not focused", async () => {
    replies["/api/chat"] = () => json(working);
    await open();
    screen.getByRole("button", { name: "New chat" }).focus();
    replies["/api/chat"] = () => json(state({ messages: working.messages }));
    await pass(CHAT_POLL_MS);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "New chat" }));
  });

  it("follows the new conversation after New chat, wherever the old one was scrolled", () => {
    const view = render(<ChatLog messages={[{ role: "agent", text: "old" }]} />);
    const log = screen.getByRole("log");
    Object.defineProperty(log, "scrollHeight", { get: () => 500 });
    Object.defineProperty(log, "clientHeight", { get: () => 100 });
    log.scrollTop = 0;
    fireEvent.scroll(log);
    view.rerender(<ChatLog messages={[]} />);
    view.rerender(<ChatLog messages={[{ role: "agent", text: "new" }]} />);
    expect(log.scrollTop).toBe(500);
  });
});

describe("ChatLog", () => {
  it("shows every message as plain text, marked You or Claude, with a phrase per tool", () => {
    const hostile = "<img src=x>\nsecond **line**";
    const { container } = render(
      <ChatLog messages={[{ role: "user", text: hostile }, { role: "agent", text: "<script>a</script>" }, ...AGENT_TOOL_NAMES.map((name) => ({ role: "tool" as const, name }))]} />,
    );
    const log = screen.getByRole("log");
    expect(container.querySelector("img, script, strong")).toBeNull();
    expect(log.querySelector(".chat-user .chat-text")!.textContent).toBe(hostile);
    expect(log.querySelector(".chat-user .chat-author")!.textContent).toBe("You");
    expect(log.querySelector(".chat-agent .chat-author")!.textContent).toBe("Claude");
    const lines = [...log.querySelectorAll(".chat-tool")].map((p) => p.textContent);
    expect(lines).toEqual(AGENT_TOOL_NAMES.map((name) => TOOL_PHRASES[name]));
    expect(new Set(lines).size).toBe(25);
    expect(lines).toContain("Looked at your accounts");
    expect(lines).toContain("Saved a chart");
  });

  it("follows new text only when scrolled to the end", () => {
    const message = (text: string) => [{ role: "agent" as const, text }];
    const view = render(<ChatLog messages={message("a")} />);
    const log = screen.getByRole("log");
    let height = 500;
    Object.defineProperty(log, "scrollHeight", { get: () => height });
    Object.defineProperty(log, "clientHeight", { get: () => 100 });
    view.rerender(<ChatLog messages={message("ab")} />);
    expect(log.scrollTop).toBe(500);
    log.scrollTop = 100;
    fireEvent.scroll(log);
    height = 600;
    view.rerender(<ChatLog messages={message("abc")} />);
    expect(log.scrollTop).toBe(100);
    log.scrollTop = 500;
    fireEvent.scroll(log);
    height = 700;
    view.rerender(<ChatLog messages={message("abcd")} />);
    expect(log.scrollTop).toBe(700);
  });
});

describe("ChatSection", () => {
  it("has the heading, the note and a labeled box, without Stop or New chat", async () => {
    await open();
    expect(screen.getByRole("heading", { level: 2, name: "Ask Claude" })).toBeTruthy();
    expect(screen.getByText("Your messages, and any data Claude looks up to answer, are sent to Anthropic.")).toBeTruthy();
    expect(box().maxLength).toBe(4000);
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sends, clears the box, and streams the answer by polling", async () => {
    replies["/api/chat/send"] = () => json(working);
    await open();
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    type("  ");
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    type("q");
    expect(sendButton().getAttribute("aria-disabled")).toBe("false");
    expect(sendButton().hasAttribute("disabled")).toBe(false);
    fireEvent.click(sendButton());
    await pass();
    expect(box().value).toBe("");
    expect(JSON.parse(calls("/api/chat/send")[0]![1].body as string)).toEqual({ text: "q", agent: "claude" });
    expect(screen.getByRole("status").textContent).toBe("Claude is working...");
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    replies["/api/chat"] = () => json(state({ status: "working", messages: [...working.messages, { role: "agent", text: "Hal" }] }));
    await pass(500);
    expect(screen.getByRole("log").textContent).toContain("Hal");
    replies["/api/chat"] = () => json(state({ messages: [...working.messages, { role: "agent", text: "Half done" }] }));
    await pass(500);
    expect(screen.getByRole("log").textContent).toContain("Half done");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  });

  it("does not send while working or when blank", async () => {
    replies["/api/chat"] = () => json(working);
    await open();
    type("more");
    fireEvent.click(sendButton());
    await press();
    expect(calls("/api/chat/send")).toHaveLength(0);
    expect(box().value).toBe("more");
  });

  it("keeps the text when the send fails, and shows the reason", async () => {
    replies["/api/chat/send"] = () => new Response("Claude is still answering. Wait, or press Stop.", { status: 409 });
    await open();
    type("keep me");
    await press();
    expect(box().value).toBe("keep me");
    expect(screen.getByRole("alert").textContent).toBe("Claude is still answering. Wait, or press Stop.");
  });

  it("sends on Enter, but not on Shift+Enter or while composing", async () => {
    replies["/api/chat/send"] = () => json(state());
    await open();
    type("q");
    expect(await press({ shiftKey: true })).toBe(false);
    await press({ isComposing: true });
    await press({ keyCode: 229 });
    expect(calls("/api/chat/send")).toHaveLength(0);
    expect(await press()).toBe(true);
    expect(calls("/api/chat/send")).toHaveLength(1);
  });

  it("stops and starts a new chat", async () => {
    replies["/api/chat"] = () => json(working);
    replies["/api/chat/stop"] = () => json(state({ messages: working.messages }));
    replies["/api/chat/new"] = () => json(state());
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await pass();
    expect(calls("/api/chat/stop")[0]![1]).toMatchObject({ method: "POST", body: "{}" });
    fireEvent.click(screen.getByRole("button", { name: "New chat" }));
    await pass();
    expect(calls("/api/chat/new")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
    expect(screen.getByRole("log").textContent).toBe("");
  });

  it("shows the chat's error as an alert", async () => {
    replies["/api/chat"] = () => json(state({ error: "Claude couldn't start. Try again." }));
    await open();
    expect(screen.getByRole("alert").textContent).toBe("Claude couldn't start. Try again.");
  });
});

describe("App", () => {
  const overview: Overview = {
    dataSet: "sample", receiptSuggestions: [], receiptChoices: [], exportsDir: "/data/sample/exports", revision: 1, charts: [], categories: [], cashFlow: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], transactions: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: { month: "2026-12", firstDate: "2026-12-21", lastDate: "2026-12-27", newestDate: null, spentCents: 0, budget: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
  };

  it("puts the chat right after money in and out on Analysis, under the sample-data note", async () => {
    window.history.replaceState(null, "", "/analysis");
    replies["/api/overview"] = () => json(overview);
    const { container } = render(<App token={TOKEN} />);
    await pass();
    const note = screen.getByText(/Showing sample data/);
    const analysis = container.querySelector('[data-page="analysis"]')!;
    expect(analysis.firstElementChild!.getAttribute("aria-labelledby")).toBe("cash-flow-heading");
    expect(analysis.children[1]).toBe(container.querySelector("section.chat"));
    expect(note.nextElementSibling).toBe(container.querySelector('[data-page="home"]'));
  });

  it("locks the page when the chat gets 401", async () => {
    replies["/api/overview"] = () => json(overview);
    replies["/api/chat"] = () => new Response("Unauthorized", { status: 401 });
    render(<App token={TOKEN} />);
    await pass();
    await pass();
    expect(screen.getByRole("heading", { name: "Open the link from your terminal" })).toBeTruthy();
  });
});

describe("the agent picker (020 AC12)", () => {
  const picker = () => screen.getByRole("combobox", { name: "Agent" }) as HTMLSelectElement;
  const hint = "Start a new chat to change the agent.";
  const talking = state({ messages: [{ role: "user", text: "q" }] });

  it("lists the agents in order and starts on Claude", async () => {
    await open();
    expect([...picker().options].map((o) => [o.value, o.textContent])).toEqual([["claude", "Claude"], ["gemini", "Gemini"]]);
    expect(picker().value).toBe("claude");
    expect(picker().disabled).toBe(false);
    expect(picker().getAttribute("aria-describedby")).toBeNull();
    expect(screen.queryByText(hint)).toBeNull();
    expect(picker().compareDocumentPosition(screen.getByRole("log")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is disabled, showing Claude's texts, until the chat has loaded", async () => {
    replies["/api/chat"] = () => new Promise<Response>(() => {});
    await open();
    expect(picker().disabled).toBe(true);
    expect(screen.getByRole("heading").textContent).toBe("Ask Claude");
    expect(screen.getByText("Your messages, and any data Claude looks up to answer, are sent to Anthropic.")).toBeTruthy();
  });

  it("sends one request for a change, and uses the new label and provider", async () => {
    replies["/api/chat/agent"] = () => json(state({ agent: "gemini" }));
    await open();
    fireEvent.change(picker(), { target: { value: "gemini" } });
    await pass(10_000);
    expect(calls("/api/chat/agent")).toHaveLength(1);
    expect(calls("/api/chat/agent")[0]![1]).toMatchObject({ method: "POST", body: '{"agent":"gemini"}' });
    expect(picker().value).toBe("gemini");
    expect(screen.getByRole("heading").textContent).toBe("Ask Gemini");
    expect(screen.getByText("Your messages, and any data Gemini looks up to answer, are sent to Google.")).toBeTruthy();
  });

  it("is disabled while there are messages, with a linked hint", async () => {
    replies["/api/chat"] = () => json(talking);
    await open();
    expect(picker().disabled).toBe(true);
    expect(document.getElementById(picker().getAttribute("aria-describedby")!)!.textContent).toBe(hint);
  });

  it("is disabled while working, and names the agent on the working line and its answers", async () => {
    replies["/api/chat"] = () => json(state({ agent: "gemini", status: "working", messages: [{ role: "agent", text: "a" }] }));
    await open();
    expect(picker().disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Gemini is working...");
    expect(screen.getByRole("log").querySelector(".chat-author")!.textContent).toBe("Gemini");
  });

  it("shows a refusal", async () => {
    replies["/api/chat/agent"] = () => new Response(hint, { status: 409 });
    await open();
    fireEvent.change(picker(), { target: { value: "gemini" } });
    await pass();
    expect(screen.getByRole("alert").textContent).toBe(hint);
    expect(picker().value).toBe("claude");
  });

  it("sends nothing without a token", async () => {
    const hook = renderHook(() => useChat(null, () => {}));
    await act(async () => { await hook.result.current.select("gemini"); });
    await pass();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("two tabs (020)", () => {
  it("never sends to an agent other than the one shown", async () => {
    // The server: another tab picks Gemini after this one has loaded.
    let server: "claude" | "gemini" = "claude";
    const delivered: string[] = [];
    fetchMock.mockImplementation(async (url, init) => {
      if (url !== "/api/chat/send") return json(state({ agent: server }));
      const body = JSON.parse(init!.body as string) as { agent?: string };
      if (body.agent !== server) return new Response("Not sent: the agent was changed elsewhere.", { status: 409 });
      delivered.push(body.agent);
      return json(state({ agent: server }));
    });
    await open();
    server = "gemini";

    type("my salary");
    await press();
    expect(delivered).toEqual([]);
    expect(screen.getByRole("alert").textContent).toContain("Not sent");
    expect(box().value).toBe("my salary");

    await pass(2000);
    expect(screen.getByRole("heading").textContent).toBe("Ask Gemini");
    expect(delivered).toEqual([]);
    await press();
    expect(delivered).toEqual(["gemini"]);
  });
});

describe("ChatLog while its page is hidden (023 AC8)", () => {
  const message = (text: string) => [{ role: "agent" as const, text }];
  /** A log whose scrollTop writes are counted, with sizes that are zero while hidden. */
  function setup() {
    const view = render(<ChatLog messages={message("a")} />);
    const log = screen.getByRole("log");
    const size = { height: 500, client: 100, top: 400, writes: 0 };
    Object.defineProperty(log, "scrollHeight", { get: () => size.height });
    Object.defineProperty(log, "clientHeight", { get: () => size.client });
    Object.defineProperty(log, "scrollTop", { get: () => size.top, set: (v: number) => { size.top = v; size.writes++; } });
    const show = (text: string, visible: boolean) => view.rerender(<ChatLog messages={message(text)} visible={visible} />);
    return { log, size, show };
  }

  it("does not scroll while hidden, and goes to the end on return if it was there", () => {
    const { log, size, show } = setup();
    fireEvent.scroll(log);
    show("a", false);
    size.height = 900;
    show("ab", false);
    // A hidden box reports no sizes; such a scroll says nothing about where the user was.
    size.height = 900;
    size.top = 0;
    size.client = -1000;
    fireEvent.scroll(log);
    show("abc", false);
    expect(size.writes).toBe(0);
    size.client = 100;
    show("abc", true);
    expect(size.top).toBe(900);
  });

  it("does not move on return if the user had scrolled up", () => {
    const { log, size, show } = setup();
    size.top = 100;
    fireEvent.scroll(log);
    show("a", false);
    size.height = 900;
    show("ab", false);
    // Zeros, as a hidden box gives, would look like "at the end".
    size.height = 0;
    size.client = 0;
    size.top = 0;
    fireEvent.scroll(log);
    size.height = 900;
    size.client = 100;
    size.top = 100;
    show("ab", true);
    expect(size.writes).toBe(0);
    expect(size.top).toBe(100);
  });
});
