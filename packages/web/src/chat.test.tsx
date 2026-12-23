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
const state = (fields: Partial<ChatState> = {}): ChatState => ({ status: "idle", messages: [], error: null, ...fields });
const working = state({ status: "working", messages: [{ role: "user", text: "q" }] });
const json = (value: unknown) => new Response(JSON.stringify(value));

const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
/** What each path answers with next. */
let replies: Record<string, () => Response | Promise<Response>>;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);

beforeEach(() => {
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
    await requestChat(TOKEN, "/api/chat/send", { text: "hi" }, signal);
    expect(calls("/api/chat")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
    expect(calls("/api/chat")[0]![1].method ?? "GET").toBe("GET");
    expect(calls("/api/chat/send")[0]![1]).toMatchObject({
      method: "POST", body: '{"text":"hi"}',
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
    await expect(hook.result.current.send("x")).resolves.toBe(false);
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
    await act(async () => { await hook.result.current.send("q"); });
    await act(async () => { late(json(state())); });
    await pass();
    expect(hook.result.current.chat).toEqual(working);
  });

  it("sends one message at a time", async () => {
    replies["/api/chat/send"] = () => new Promise<Response>(() => {});
    const hook = renderHook(() => useChat(TOKEN, () => {}));
    await pass();
    act(() => { void hook.result.current.send("a"); });
    await expect(hook.result.current.send("b")).resolves.toBe(false);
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
    expect(new Set(lines).size).toBe(10);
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
    expect(JSON.parse(calls("/api/chat/send")[0]![1].body as string)).toEqual({ text: "q" });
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
    revision: 1, charts: [], categories: [], cashFlow: [], spending: [], rules: [], ruleProposals: [], transactions: [],
    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
  };

  it("puts the chat right after the sample-data note", async () => {
    replies["/api/overview"] = () => json(overview);
    const { container } = render(<App token={TOKEN} />);
    await pass();
    const note = screen.getByText(/Showing sample data/);
    expect(note.nextElementSibling).toBe(container.querySelector("section.chat"));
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
