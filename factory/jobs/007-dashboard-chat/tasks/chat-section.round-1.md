target: packages/web/src/ChatSection.tsx
markers: chat-log, chat-section

## Functions
```ts
// FACTORY:BEGIN chat-log
/**
 * <div className="chat-log" role="log" aria-label="Conversation" tabIndex={0}> holding, in order:
 * - a "user" or "agent" message: <div className="chat-message chat-<role>"> with
 *   <p className="chat-author">You</p> (or Claude) and <p className="chat-text">{text}</p>. The
 *   text is only ever a React child, never HTML; CSS keeps its line breaks.
 * - a "tool" message: <p className="chat-tool">{TOOL_PHRASES[name]}</p>.
 * The box follows new text only if it was already scrolled to the end: keep a ref `atEnd`
 * (initially true), set in onScroll to scrollHeight - scrollTop - clientHeight <= 4; in a
 * useLayoutEffect on [messages], if atEnd is true set scrollTop = scrollHeight. An empty
 * `messages` (a new chat) sets atEnd back to true.
 */
export function ChatLog({ messages }: { messages: ChatMessage[] }): ReactElement {
  const logRef = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);

  const handleScroll = () => {
    const el = logRef.current;
    if (!el) return;
    atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 4;
  };

  useLayoutEffect(() => {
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
            <p className="chat-author">{msg.role === "user" ? "You" : "Claude"}</p>
            <p className="chat-text">{msg.text}</p>
          </div>
        )
      )}
    </div>
  );
}
// FACTORY:END chat-log

// FACTORY:BEGIN chat-section
/**
 * <section className="chat" aria-labelledby="chat-heading"> with, in order:
 * - <h2 id="chat-heading">Ask Claude</h2>
 * - <p className="note">Your messages, and any data Claude looks up to answer, are sent to
 *   Anthropic.</p>
 * - <ChatLog messages={chat?.messages ?? []} />
 * - while chat.status is "working": <div className="chat-working"> with
 *   <p role="status">Claude is working...</p> and <button type="button">Stop</button> (stop()).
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
export function ChatSection({ token, onLocked }: { token: string | null; onLocked: () => void }): ReactElement {
  const { chat, problem, send, stop, reset } = useChat(token, onLocked);
  const [text, setText] = useState("");

  const working = chat?.status === "working";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (working || text.trim() === "") return;
    const sentText = text;
    const ok = await send(text);
    if (ok && text === sentText) {
      setText("");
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

  return (
    <section className="chat" aria-labelledby="chat-heading">
      <h2 id="chat-heading">Ask Claude</h2>
      <p className="note">Your messages, and any data Claude looks up to answer, are sent to Anthropic.</p>
      <ChatLog messages={chat?.messages ?? []} />
      {working && (
        <div className="chat-working">
          <p role="status">Claude is working...</p>
          <button type="button" onClick={stop}>Stop</button>
        </div>
      )}
      {chat?.error && <p role="alert" className="chat-error">{chat.error}</p>}
      {problem && <p role="alert" className="chat-error">{problem}</p>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="chat-input">Your message</label>
        <textarea id="chat-input" rows={3} maxLength={MAX_CHAT_TEXT} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={handleKeyDown} />
        <button type="submit" aria-disabled={working || text.trim() === ""}>Send</button>
      </form>
      {chat?.messages && chat.messages.length > 0 && (
        <button type="button" onClick={reset}>New chat</button>
      )}
    </section>
  );
}
// FACTORY:END chat-section
```

## Output
```
x keeps what was typed while the send was in flight: expected '' to be 'first and more'
x moves focus to the box after Stop / New chat
x moves focus to the box when Stop goes away while focused: activeElement is body
x follows the new conversation after New chat: expected 0 to be 500
```

## Diagnosis and fixes
1. `text === sentText` compares two values from the same render, so it is always true. Use `setText((current) => (current === sentText ? "" : current))`.
2. Add `const textareaRef = useRef<HTMLTextAreaElement>(null)` on the textarea; Stop and New chat onClick also call textareaRef.current?.focus().
3. const stopRef = useCallback((node: HTMLButtonElement) => { return () => { if (document.activeElement === node) textareaRef.current?.focus(); }; }, []); and <button ref={stopRef}> on Stop. useCallback is already imported.
4. ChatLog: in the layout effect, if messages.length === 0 set atEnd.current = true first.

## Context
ChatControls: packages/web/src/chat.ts.

## Tests
packages/web/src/chat.test.tsx: describe 'ChatLog', 'ChatSection', 'ChatSection: typing and focus'.

## Constraints
Keep all other behaviour, and follow the doc comments, which are updated. No new functions at module level, no new imports, no `any`.
