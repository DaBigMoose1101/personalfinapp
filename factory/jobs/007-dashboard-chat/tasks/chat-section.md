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
 * useLayoutEffect on [messages], if atEnd is true set scrollTop = scrollHeight.
 */
export function ChatLog({ messages }: { messages: ChatMessage[] }): ReactElement {
  throw new Error("not implemented");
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
 */
export function ChatSection({ token, onLocked }: { token: string | null; onLocked: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END chat-section

```

## Context
useChat: packages/web/src/chat.ts (the ChatControls type and doc comment). TOOL_PHRASES and imports: top of packages/web/src/ChatSection.tsx. Style of a section: packages/web/src/RulesSection.tsx.

## Tests
packages/web/src/chat.test.tsx: describe 'ChatLog', 'ChatSection', 'App'.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess. No inline styles, no dangerouslySetInnerHTML.
