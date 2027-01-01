// The chat section ("Ask Claude" or "Ask Gemini"): the conversation and the message box.
import type { AgentToolName } from "@finapp/shared/agent-tools";
import { CHAT_AGENTS, MAX_CHAT_TEXT, type ChatAgentId, type ChatMessage } from "@finapp/shared/chat";
import { useCallback, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactElement } from "react";
import { useChat } from "./chat.ts";

/** The line shown when the agent used a tool. */
export const TOOL_PHRASES: Record<AgentToolName, string> = {
  get_categories: "Looked at your categories",
  get_accounts: "Looked at your accounts",
  list_transactions: "Looked at your transactions",
  get_cash_flow: "Looked at your cash flow",
  get_money_flow: "Looked at where your money goes",
  label_transactions: "Labeled transactions",
  propose_merchant_rule: "Suggested a rule",
  list_charts: "Looked at your charts",
  save_chart: "Saved a chart",
  remove_chart: "Removed a chart",
  propose_budget: "Suggested a budget",
  propose_goal: "Suggested a goal",
  get_plans: "Looked at your budgets and goals",
  get_forecast: "Looked at your cash forecast",
  get_spending_limit: "Looked at your spending limit",
  get_debt_payoff: "Compared ways to pay off your debts",
  get_cost_cuts: "Looked for ways to cut costs",
  propose_metric: "Suggested a metric",
  get_metrics: "Looked at your metrics",
  export_data: "Exported data",
  get_bank_connections: "Checked your bank connections",
  get_email_inboxes: "Listed your inboxes",
  search_email: "Searched your email",
  read_email: "Read an email",
  submit_receipt: "Submitted a receipt",
};

// FACTORY:BEGIN chat-log
/**
 * <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0}> holding, in order:
 * - a "user" or "agent" message: <div className="chat-message chat-<role>"> with
 *   <p className="chat-author">You</p> (or `label`, the agent's name) and <p className="chat-text">{text}</p>. The
 *   text is only ever a React child, never HTML; CSS keeps its line breaks.
 * - a "tool" message: <p className="chat-tool">{TOOL_PHRASES[name]}</p>.
 * The box follows new text only if it was already scrolled to the end: keep a ref `atEnd`
 * (initially true), set in onScroll to scrollHeight - scrollTop - clientHeight <= 4; in a
 * useLayoutEffect on [messages, visible], set scrollTop = scrollHeight only if `visible` and atEnd
 * is true. An empty `messages` (a new chat) sets atEnd back to true, also while not visible.
 * `visible` (default true) is false while the log's page is hidden: a hidden box has no height, so
 * onScroll does nothing then (atEnd keeps its value) and scrollTop is never set. On becoming
 * visible again the effect goes to the end if the log was at its end before.
 */
export function ChatLog({ messages, label = "Claude", visible = true }: { messages: ChatMessage[]; label?: string; visible?: boolean }): ReactElement {
  const logRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const handleScroll = () => {
    if (!visible) return;
    const el = logRef.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 4;
  };

  useLayoutEffect(() => {
    if (messages.length === 0) {
      atEnd.current = true;
    }
    if (visible && atEnd.current) {
      const el = logRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [messages, visible]);

  return (
    <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0} onScroll={handleScroll} ref={logRef}>
      {messages.map((msg, i) =>
        msg.role === "tool" ? (
          <p className="chat-tool" key={i}>
            {TOOL_PHRASES[msg.name]}
          </p>
        ) : (
          <div className={`chat-message chat-${msg.role}`} key={i}>
            <p className="chat-author">{msg.role === "user" ? "You" : label}</p>
            <p className="chat-text">{msg.text}</p>
          </div>
        )
      )}
    </div>
  );
}
// FACTORY:END chat-log

/**
 * The agent picker: <div className="chat-agent"> holding, in order:
 * - <label htmlFor="chat-agent">Agent</label>
 * - <select id="chat-agent" value={agent} disabled={disabled}> with one
 *   <option key={a.id} value={a.id}>{a.label}</option> per entry of CHAT_AGENTS, in order; onChange
 *   calls onSelect(event.target.value as ChatAgentId); aria-describedby="chat-agent-hint" only when
 *   `locked`.
 * - when `locked`: <p id="chat-agent-hint" className="note">Start a new chat to change the
 *   agent.</p> (the whole text on one line of JSX).
 */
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
      {locked && <p id="chat-agent-hint" className="note">Start a new chat to change the agent.</p>}
    </div>
  );
}

// FACTORY:BEGIN chat-section
/**
 * <section className="chat" aria-labelledby="chat-heading"> with, in order:
 * - <h2 id="chat-heading">Ask {label}</h2>, label and provider being the chosen agent's (Claude's
 *   until the chat has loaded)
 * - <p className="note"> saying that messages and looked-up data are sent to the provider
 * - <AgentPicker>, disabled until loaded, while working and while there are messages
 * - <ChatLog messages={chat?.messages ?? []} label={label} visible={visible} /> (`visible`, a prop
 *   with default true, is false while the chat's page is hidden; nothing else depends on it)
 * - while chat.status is "working": <div className="chat-working"> with
 *   <p role="status">{label} is working...</p> and <button type="button">Stop</button> (stop()).
 * - <p role="alert" className="chat-error"> for chat.error, and one for `problem`, each only when
 *   not null.
 * - <form> (onSubmit: preventDefault, then submit) with <label htmlFor="chat-input">Your
 *   message</label>, <textarea id="chat-input" rows={3} maxLength={MAX_CHAT_TEXT}> and
 *   <button type="submit" aria-disabled={working or text.trim() === ""}>Send</button> (never the
 *   `disabled` attribute).
 * - when there are messages: <button type="button">New chat</button> (reset()).
 * {chat, problem, send, stop, reset} come from useChat(token, onLocked).
 * Submit does nothing while working or when the text is blank. Otherwise it awaits send(text)
 * and clears the box only if that resolved true (and the box still holds what was sent).
 * In the textarea, Enter without Shift does preventDefault and submits; Shift+Enter adds a line;
 * an Enter during IME composition (event.nativeEvent.isComposing, or keyCode 229) does nothing.
 * The box is cleared with a functional update, setText((current) => current === sent ? "" :
 * current), so what was typed while the send was in flight is kept.
 * Focus is never lost to the page body: clicking Stop or New chat also focuses the textarea (a
 * ref). And the Stop button, which also disappears by itself when the answer ends, has a stable
 * callback ref (useCallback with [] deps, never inline) that returns a cleanup: if
 * document.activeElement is that button when the ref is detached, focus the textarea.
 */
export function ChatSection({ token, onLocked, visible = true }: { token: string | null; onLocked: () => void; visible?: boolean }): ReactElement {
  const { chat, problem, send, stop, reset, select } = useChat(token, onLocked);
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const working = chat?.status === "working";
  // Claude's until the chat has loaded.
  const { id: agent, label, provider } = CHAT_AGENTS.find((a) => a.id === chat?.agent) ?? CHAT_AGENTS[0]!;
  const locked = (chat?.messages.length ?? 0) > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (working || text.trim() === "") return;
    const sentText = text;
    const ok = await send(text, agent);
    if (ok) {
      setText((current) => (current === sentText ? "" : current));
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      if (e.shiftKey) return;
      e.preventDefault();
      const form = e.currentTarget.closest("form");
      form?.requestSubmit();
    }
  };

  const stopRef = useCallback((node: HTMLButtonElement) => {
    return () => {
      if (document.activeElement === node) {
        textareaRef.current?.focus();
      }
    };
  }, []);

  return (
    <section className="chat" aria-labelledby="chat-heading">
      <h2 id="chat-heading">Ask {label}</h2>
      <p className="note">Your messages, and any data {label} looks up to answer, are sent to {provider}.</p>
      <AgentPicker agent={agent} disabled={chat === null || working || locked} locked={locked} onSelect={select} />
      <ChatLog messages={chat?.messages ?? []} label={label} visible={visible} />
      {working && (
        <div className="chat-working">
          <p role="status">{label} is working...</p>
          <button type="button" onClick={() => { stop(); textareaRef.current?.focus(); }} ref={stopRef}>Stop</button>
        </div>
      )}
      {chat?.error && <p role="alert" className="chat-error">{chat.error}</p>}
      {problem && <p role="alert" className="chat-error">{problem}</p>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="chat-input">Your message</label>
        <textarea id="chat-input" rows={3} maxLength={MAX_CHAT_TEXT} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={handleKeyDown} ref={textareaRef} />
        <button type="submit" aria-disabled={working || text.trim() === ""}>Send</button>
      </form>
      {chat?.messages && chat.messages.length > 0 && (
        <button type="button" onClick={() => { reset(); textareaRef.current?.focus(); }}>New chat</button>
      )}
    </section>
  );
}
// FACTORY:END chat-section
