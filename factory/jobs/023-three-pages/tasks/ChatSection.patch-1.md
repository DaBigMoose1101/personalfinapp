target: packages/web/src/ChatSection.tsx
markers: chat-log

## Functions
```tsx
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
```

## Failure
ChatLog while its page is hidden:
- "does not scroll while hidden, and goes to the end on return if it was there": expected scrollTop +0 to be 900
- "does not move on return if the user had scrolled up": expected 1 write to be 0

## Diagnosis
handleScroll ignores `visible`. The doc comment says onScroll does nothing while not visible: a scroll event from a hidden box has meaningless sizes and must not change atEnd.

## Fix
1. In handleScroll, return immediately when `visible` is false. Change nothing else.

## Context
`visible` is the prop of ChatLog, default true.

## Tests
packages/web/src/chat.test.tsx (describe 'ChatLog while its page is hidden')

## Constraints
Only the existing imports. No new functions.
