target: packages/web/src/ChatSection.tsx
markers: chat-log, chat-section

## Functions
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END chat-log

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
  throw new Error("not implemented");
}
// FACTORY:END chat-section
```

## Context
TOOL_PHRASES and AgentPicker are in the same file. ChatMessage, CHAT_AGENTS, MAX_CHAT_TEXT: @finapp/shared/chat; useChat: ./chat.ts.

Both functions before this change. Keep their behaviour exactly; the only change is the `visible` prop described in the doc comments:
```tsx
export function ChatLog({ messages, label = "Claude" }: { messages: ChatMessage[]; label?: string }): ReactElement {
  const logRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const handleScroll = () => {
    const el = logRef.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 4;
  };

  useLayoutEffect(() => {
    if (messages.length === 0) {
      atEnd.current = true;
    }
    if (atEnd.current) {
      const el = logRef.current;
      if (el) {
        el.scrollTop = el.scrollHeight;
      }
    }
  }, [messages]);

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

export function ChatSection({ token, onLocked }: { token: string | null; onLocked: () => void }): ReactElement {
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
      <ChatLog messages={chat?.messages ?? []} label={label} />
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
```

## Tests
packages/web/src/chat.test.tsx (describe 'ChatLog', 'ChatSection', 'ChatLog while its page is hidden'); packages/web/src/pages-app.test.tsx

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. No inline styles.
