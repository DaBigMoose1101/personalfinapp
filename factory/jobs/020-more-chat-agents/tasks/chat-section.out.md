# implement chat-section

target: packages/web/src/ChatSection.tsx
markers: agent-picker

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/web/src/ChatSection.tsx`
2. Marker: `agent-picker`
3. I need to implement the `AgentPicker` function

The function should:
- Render a `<div className="chat-agent">` containing:
  - A `<label htmlFor="chat-agent">Agent</label>`
  - A `<select id="chat-agent" value={agent} disabled={disabled}>` with options for each entry in `CHAT_AGENTS`
  - When `locked` is true, a `<p id="chat-agent-hint" className="note">Start a new chat to change the agent.</p>`

Let me first check the context files to understand the types and constants.

### Tool read_file

```
{"path":"packages/shared/src/chat.ts"}
```

→

```
    1  // The dashboard chat's data, as the server sends it. No imports of code: the dashboard uses it.
    2  import type { AgentToolName } from "./agent-tools.ts";
    3  
    4  export type ChatMessage = { role: "user" | "agent"; text: string } | { role: "tool"; name: AgentToolName };
    5  /** The agents the chat can use. */
    6  export type ChatAgentId = "claude" | "gemini";
    7  
    8  /** In the order the picker lists them. `provider` is who receives the user's messages and data. */
    9  export const CHAT_AGENTS: readonly { id: ChatAgentId; label: string; provider: string }[] = [
   10    { id: "claude", label: "Claude", provider: "Anthropic" },
   11    { id: "gemini", label: "Gemini", provider: "Google" },
   12  ];
   13  
   14  export type ChatState = { agent: ChatAgentId; status: "idle" | "working"; messages: ChatMessage[]; error: string | null };
   15  
   16  /** The longest message the user can send. */
   17  export const MAX_CHAT_TEXT = 4000;
```

### Tool read_file

```
{"path":"packages/web/src/ChatSection.tsx"}
```

→

```
    1  // The "Ask Claude" section: the conversation and the message box.
    2  import type { AgentToolName } from "@finapp/shared/agent-tools";
    3  import { CHAT_AGENTS, MAX_CHAT_TEXT, type ChatAgentId, type ChatMessage } from "@finapp/shared/chat";
    4  import { useCallback, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactElement } from "react";
    5  import { useChat } from "./chat.ts";
    6  
    7  /** The line shown when the agent used a tool. */
    8  export const TOOL_PHRASES: Record<AgentToolName, string> = {
    9    get_categories: "Looked at your categories",
   10    get_accounts: "Looked at your accounts",
   11    list_transactions: "Looked at your transactions",
   12    get_cash_flow: "Looked at your cash flow",
   13    get_money_flow: "Looked at where your money goes",
   14    label_transactions: "Labeled transactions",
   15    propose_merchant_rule: "Suggested a rule",
   16    list_charts: "Looked at your charts",
   17    save_chart: "Saved a chart",
   18    remove_chart: "Removed a chart",
   19    propose_budget: "Suggested a budget",
   20    propose_goal: "Suggested a goal",
   21    get_plans: "Looked at your budgets and goals",
   22    get_forecast: "Looked at your cash forecast",
   23    get_spending_limit: "Looked at your spending limit",
   24    get_debt_payoff: "Compared ways to pay off your debts",
   25    get_cost_cuts: "Looked for ways to cut costs",
   26    propose_metric: "Suggested a metric",
   27    get_metrics: "Looked at your metrics",
   28    export_data: "Exported data",
   29    get_bank_connections: "Checked your bank connections",
   30  };
   31  
   32  /**
   33   * <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0}> holding, in order:
   34   * - a "user" or "agent" message: <div className="chat-message chat-<role>"> with
   35   *   <p className="chat-author">You</p> (or `label`, the agent's name) and <p className="chat-text">{text}</p>. The
   36   *   text is only ever a React child, never HTML; CSS keeps its line breaks.
   37   * - a "tool" message: <p className="chat-tool">{TOOL_PHRASES[name]}</p>.
   38   * The box follows new text only if it was already scrolled to the end: keep a ref `atEnd`
   39   * (initially true), set in onScroll to scrollHeight - scrollTop - clientHeight <= 4; in a
   40   * useLayoutEffect on [messages], if atEnd is true set scrollTop = scrollHeight. An empty
   41   * `messages` (a new chat) sets atEnd back to true.
   42   */
   43  export function ChatLog({ messages, label = "Claude" }: { messages: ChatMessage[]; label?: string }): ReactElement {
   44    const logRef = useRef<HTMLDivElement>(null);
   45    const atEnd = useRef(true);
   46  
   47    const handleScroll = () => {
   48      const el = logRef.current;
   49      if (!el) return;
   50      atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 4;
   51    };
   52  
   53    useLayoutEffect(() => {
   54      if (messages.length === 0) {
   55        atEnd.current = true;
   56      }
   57      if (atEnd.current) {
   58        const el = logRef.current;
   59        if (el) {
   60          el.scrollTop = el.scrollHeight;
   61        }
   62      }
   63    }, [messages]);
   64  
   65    return (
   66      <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0} onScroll={handleScroll} ref={logRef}>
   67        {messages.map((msg, i) =>
   68          msg.role === "tool" ? (
   69            <p className="chat-tool" key={i}>
   70              {TOOL_PHRASES[msg.name]}
   71            </p>
   72          ) : (
   73            <div className={`chat-message chat-${msg.role}`} key={i}>
   74              <p className="chat-author">{msg.role === "user" ? "You" : label}</p>
   75              <p className="chat-text">{msg.text}</p>
   76            </div>
   77          )
   78        )}
   79      </div>
   80    );
   81  }
   82  
   83  // FACTORY:BEGIN agent-pi
```

### Tool read_file

```
{"path":"packages/web/src/chat.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC13: the chat in the dashboard.
    3  import type { ChatState } from "@finapp/shared/chat";
    4  import type { Overview } from "@finapp/shared/overview";
    5  import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
    6  import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
    7  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    8  import { App } from "./App.tsx";
    9  import { CHAT_POLL_MS, CHAT_RETRY_MS, requestChat, useChat } from "./chat.ts";
   10  import { ChatLog, ChatSection, TOOL_PHRASES } from "./ChatSection.tsx";
   11  import { NOT_RUNNING } from "./load.ts";
   12  
   13  const TOKEN = "ab".repeat(32);
   14  const state = (fields: Partial<ChatState> = {}): ChatState => ({ agent: "claude", status: "idle", messages: [], error: null, ...fields });
   15  const working = state({ status: "working", messages: [{ role: "user", text: "q" }] });
   16  const json = (value: unknown) => new Response(JSON.stringify(value));
   17  
   18  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   19  /** What each path answers with next. */
   20  let replies: Record<string, () => Response | Promise<Response>>;
   21  const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url === path);
   22  
   23  beforeEach(() => {
   24    vi.useFakeTimers();
   25    fetchMock.mockReset();
   26    replies = { "/api/chat": () => json(state()) };
   27    fetchMock.mockImplementation(async (url) => {
   28      const reply = replies[url];
   29      if (!reply) throw new TypeError("no route");
   30      return reply();
   31    });
   32    vi.stubGlobal("fetch", fetchMock);
   33  });
   34  afterEach(() => {
   35    cleanup();
   36    vi.unstubAllGlobals();
   37    vi.useRealTimers();
   38  });
   39  
   40  const pass = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
   41  async function open(onLocked = () => {}) {
   42    const view = render(<ChatSection token={TOKEN} onLocked={onLocked} />);
   43    await pass();
   44    return view;
   45  }
   46  const box = () => screen.getByRole("textbox", { name: "Your message" }) as HTMLTextAreaElement;
   47  const sendButton = () => screen.getByRole("button", { name: "Send" });
   48  const type = (value: string) => fireEvent.change(box(), { target: { value } });
   49  const press = async (options: object = {}) => {
   50    const notPrevented = fireEvent.keyDown(box(), { key: "Enter", ...options });
   51    await pass();
   52    return !notPrevented;
   53  };
   54  
   55  describe("requestChat", () => {
   56    const signal = new AbortController().signal;
   57    it("GETs with the token, and POSTs JSON", async () => {
   58      replies["/api/chat/send"] = () => json(state());
   59      await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "ok", chat: state() });
   60      await requestChat(TOKEN, "/api/chat/send", { text: "hi" }, signal);
   61      expect(calls("/api/chat")[0]![1]).toMatchObject({ headers: { Authorization: `Bearer ${TOKEN}` }, signal });
   62      expect(calls("/api/chat")[0]![1].method ?? "GET").toBe("GET");
   63      expect(calls("/api/chat/send")[0]![1]).toMatchObject({
   64        method: "POST", body: '{"text":"hi"}',
   65        headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
   66      });
   67    });
   68  
   69    it("names 401, other errors and no server", async () => {
   70      replies["/api/chat"] = () => new Response("Unauthorized", { status: 401 });
   71      await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "locked" });
   72      replies["/api/chat"] = () => new Response("busy", { status: 409 });
   73      await expect(requestChat(TOKEN, "/api/chat", undefined, signal)).resolves.toEqual({ status: "error", message
```

## Turn 2 (tool_calls)

### Thinking

Let me read the rest of the test file to find the specific test for the agent picker.

### Tool read_file

```
{"path":"packages/web/src/chat.test.tsx","start_line":400}
```

→

```
  400      expect(sendButton().getAttribute("aria-disabled")).toBe("true");
  401      replies["/api/chat"] = () => json(state({ status: "working", messages: [...working.messages, { role: "agent", text: "Hal" }] }));
  402      await pass(500);
  403      expect(screen.getByRole("log").textContent).toContain("Hal");
  404      replies["/api/chat"] = () => json(state({ messages: [...working.messages, { role: "agent", text: "Half done" }] }));
  405      await pass(500);
  406      expect(screen.getByRole("log").textContent).toContain("Half done");
  407      expect(screen.queryByRole("status")).toBeNull();
  408      expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  409    });
  410  
  411    it("does not send while working or when blank", async () => {
  412      replies["/api/chat"] = () => json(working);
  413      await open();
  414      type("more");
  415      fireEvent.click(sendButton());
  416      await press();
  417      expect(calls("/api/chat/send")).toHaveLength(0);
  418      expect(box().value).toBe("more");
  419    });
  420  
  421    it("keeps the text when the send fails, and shows the reason", async () => {
  422      replies["/api/chat/send"] = () => new Response("Claude is still answering. Wait, or press Stop.", { status: 409 });
  423      await open();
  424      type("keep me");
  425      await press();
  426      expect(box().value).toBe("keep me");
  427      expect(screen.getByRole("alert").textContent).toBe("Claude is still answering. Wait, or press Stop.");
  428    });
  429  
  430    it("sends on Enter, but not on Shift+Enter or while composing", async () => {
  431      replies["/api/chat/send"] = () => json(state());
  432      await open();
  433      type("q");
  434      expect(await press({ shiftKey: true })).toBe(false);
  435      await press({ isComposing: true });
  436      await press({ keyCode: 229 });
  437      expect(calls("/api/chat/send")).toHaveLength(0);
  438      expect(await press()).toBe(true);
  439      expect(calls("/api/chat/send")).toHaveLength(1);
  440    });
  441  
  442    it("stops and starts a new chat", async () => {
  443      replies["/api/chat"] = () => json(working);
  444      replies["/api/chat/stop"] = () => json(state({ messages: working.messages }));
  445      replies["/api/chat/new"] = () => json(state());
  446      await open();
  447      fireEvent.click(screen.getByRole("button", { name: "Stop" }));
  448      await pass();
  449      expect(calls("/api/chat/stop")[0]![1]).toMatchObject({ method: "POST", body: "{}" });
  450      fireEvent.click(screen.getByRole("button", { name: "New chat" }));
  451      await pass();
  452      expect(calls("/api/chat/new")).toHaveLength(1);
  453      expect(screen.queryByRole("button", { name: "New chat" })).toBeNull();
  454      expect(screen.getByRole("log").textContent).toBe("");
  455    });
  456  
  457    it("shows the chat's error as an alert", async () => {
  458      replies["/api/chat"] = () => json(state({ error: "Claude couldn't start. Try again." }));
  459      await open();
  460      expect(screen.getByRole("alert").textContent).toBe("Claude couldn't start. Try again.");
  461    });
  462  });
  463  
  464  describe("App", () => {
  465    const overview: Overview = {
  466      dataSet: "sample", exportsDir: "/data/sample/exports", revision: 1, charts: [], categories: [], cashFlow: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], transactions: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
  467      accounts: [{ id: "chk", name: "Everyday", institution
```

## Turn 3 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement the `AgentPicker` function based on the doc comment and the tests.

From the doc comment:
- `<div className="chat-agent">` containing:
  - `<label htmlFor="chat-agent">Agent</label>`
  - `<select id="chat-agent" value={agent} disabled={disabled}>` with one `<option key={a.id} value={a.id}>{a.label}</option>` per entry of `CHAT_AGENTS`, in order; onChange calls `onSelect(event.target.value as ChatAgentId)`; `aria-describedby="chat-agent-hint"` only when `locked`.
  - when `locked`: `<p id="chat-agent-hint" className="note">Start a new chat to change the agent.</p>`

Looking at the tests:
- Line 489: `picker()` gets the combobox with name "Agent" - this means the `<label>` text "Agent" should be the accessible name for the `<select>`. Since the select doesn't have an `aria-label`, the label's text will be associated via `htmlFor`.
- Line 495: Options should be in order: [["claude", "Claude"], ["gemini", "Gemini"]]
- Line 496: picker().value should be "claude" initially
- Line 497: picker().disabled should be false initially
- Line 498: picker().getAttribute("aria-describedby") should be null initially (not locked)
- Line 499: hint should not be present initially
- Line 527: When locked, the select should have `aria-describedby` pointing to the hint, and the hint's textContent should be "Start a new chat to change the agent."

Let me write the implementation:

```tsx
export function AgentPicker({ agent, disabled, locked, onSelect }: {
  agent: ChatAgentId;
  disabled: boolean;
  locked: boolean;
  onSelect: (agent: ChatAgentId) => void;
}): ReactElement {
  return (
    <div className="chat-agent">
      <label htmlFor="chat-agent">Agent</label>
      <select
        id="chat-agent"
        value={agent}
        disabled={disabled}
        onChange={(e) => onSelect(e.target.value as ChatAgentId)}
        aria-describedby={locked ? "chat-agent-hint" : undefined}
      >
        {CHAT_AGENTS.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label}
          </option>
        ))}
      </select>
      {locked && (
        <p id="chat-agent-hint" className="note">
          Start a new chat to change the agent.
        </p>
      )}
    </div>
  );
}
```

Wait, I need to check the doc comment again: "aria-describedby="chat-agent-hint" only when `locked`". The test on line 498 expects `picker().getAttribute("aria-describedby")` to be null when not locked. So I should use `undefined` or not set it at all when not locked. Using `undefined` should work in React - it won't render the attribute.

Actually, looking more carefully at the test on line 527:
```ts
expect(document.getElementById(picker().getAttribute("aria-describedby")!)!.textContent).toBe(hint);
```

This expects `aria-describedby` to be set to "chat-agent-hint" when locked, and the hint element to have that id.

The doc comment says "the whole text on one line of JSX" for the hint paragraph. Let me make sure I put it on one line:
`<p id="chat-agent-hint" className="note">Start a new chat to change the agent.</p>`

Let me finalize the implementation.

### Tool write_function

```
{"marker":"agent-picker","code":"// FACTORY:BEGIN agent-picker\n/**\n * The agent picker: <div className=\"chat-agent\"> holding, in order:\n * - <label htmlFor=\"chat-agent\">Agent</label>\n * - <select id=\"chat-agent\" value={agent} disabled={disabled}> with one\n *   <option key={a.id} value={a.id}>{a.label}</option> per entry of CHAT_AGENTS, in order; onChange\n *   calls onSelect(event.target.value as ChatAgentId); aria-describedby=\"chat-agent-hint\" only when\n *   `locked`.\n * - when `locked`: <p id=\"chat-agent-hint\" className=\"note\">Start a new chat to change the\n *   agent.</p> (the whole text on one line of JSX).\n */\nexport function AgentPicker({ agent, disabled, locked, onSelect }: {\n  agent: ChatAgentId;\n  disabled: boolean;\n  locked: boolean;\n  onSelect: (agent: ChatAgentId) => void;\n}): ReactElement {\n  return (\n    <div className=\"chat-agent\">\n      <label htmlFor=\"chat-agent\">Agent</label>\n      <select\n        id=\"chat-agent\"\n        value={agent}\n        disabled={disabled}\n        onChange={(e) => onSelect(e.target.value as ChatAgentId)}\n        aria-describedby={locked ? \"chat-agent-hint\" : undefined}\n      >\n        {CHAT_AGENTS.map((a) => (\n          <option key={a.id} value={a.id}>\n            {a.label}\n          </option>\n        ))}\n      </select>\n      {locked && <p id=\"chat-agent-hint\" className=\"note\">Start a new chat to change the agent.</p>}\n    </div>\n  );\n}\n// FACTORY:END agent-picker"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"agent-picker","code":"/**\n * The agent picker: <div className=\"chat-agent\"> holding, in order:\n * - <label htmlFor=\"chat-agent\">Agent</label>\n * - <select id=\"chat-agent\" value={agent} disabled={disabled}> with one\n *   <option key={a.id} value={a.id}>{a.label}</option> per entry of CHAT_AGENTS, in order; onChange\n *   calls onSelect(event.target.value as ChatAgentId); aria-describedby=\"chat-agent-hint\" only when\n *   `locked`.\n * - when `locked`: <p id=\"chat-agent-hint\" className=\"note\">Start a new chat to change the\n *   agent.</p> (the whole text on one line of JSX).\n */\nexport function AgentPicker({ agent, disabled, locked, onSelect }: {\n  agent: ChatAgentId;\n  disabled: boolean;\n  locked: boolean;\n  onSelect: (agent: ChatAgentId) => void;\n}): ReactElement {\n  return (\n    <div className=\"chat-agent\">\n      <label htmlFor=\"chat-agent\">Agent</label>\n      <select\n        id=\"chat-agent\"\n        value={agent}\n        disabled={disabled}\n        onChange={(e) => onSelect(e.target.value as ChatAgentId)}\n        aria-describedby={locked ? \"chat-agent-hint\" : undefined}\n      >\n        {CHAT_AGENTS.map((a) => (\n          <option key={a.id} value={a.id}>\n            {a.label}\n          </option>\n        ))}\n      </select>\n      {locked && <p id=\"chat-agent-hint\" className=\"note\">Start a new chat to change the agent.</p>}\n    </div>\n  );\n}"}
```

→

```
OK: wrote 36 lines between the agent-picker markers; all functions written
```

## Stopped: every marker written
