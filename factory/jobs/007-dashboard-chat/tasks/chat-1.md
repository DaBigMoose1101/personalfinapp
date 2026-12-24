target: packages/server/src/chat.ts
markers: chat-state, chat-add-message, chat-add-text, chat-new-slot, chat-discard, chat-finish

## Functions
```ts
  // FACTORY:BEGIN chat-state
  /**
   * A copy of the conversation: status "working" while this.turn is not null, else "idle";
   * messages is a new array of new (shallow-copied) objects; error is this.error. Changing the
   * result never changes this object.
   */
  state(): ChatState {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-state


  // FACTORY:BEGIN chat-add-message
  /** Appends `message`, then drops the oldest messages so that at most MAX_MESSAGES remain. */
  private addMessage(message: ChatMessage): void {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-add-message


  // FACTORY:BEGIN chat-add-text
  /**
   * Adds text from the agent. If the last message has role "agent", its text becomes
   * (old + text).slice(0, MAX_MESSAGE_CHARS); otherwise this.addMessage a new
   * { role: "agent", text: text.slice(0, MAX_MESSAGE_CHARS) }.
   */
  private addText(text: string): void {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-add-text


  // FACTORY:BEGIN chat-new-slot
  /**
   * Starts an agent and returns its slot (does not assign this.slot). The slot's `agent` is
   * new Promise((resolve) => resolve(this.start(events))), so a synchronous throw becomes a
   * rejection. Also call agent.catch(() => {}) so a rejection is never unhandled. The events act
   * only while this.slot is this very slot (otherwise they are ignored):
   * - onText(text): this.addText(text);
   * - onTool(name): this.addMessage({ role: "tool", name });
   * - onExit(): set this.slot = null; then, if this.turn is not null and its slot is this slot,
   *   this.finish(this.turn, this.turn.stopped ? null : UNEXPECTED_EXIT).
   */
  private newSlot(): Slot {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-new-slot


  // FACTORY:BEGIN chat-discard
  /**
   * Closes a slot's agent. If this.slot is `slot`, sets this.slot = null at once. Returns a
   * promise that awaits slot.agent and then its close(); it never rejects (a failed start or
   * close is ignored). The promise is kept in this.closing until it settles.
   */
  private discard(slot: Slot): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-discard


  // FACTORY:BEGIN chat-finish
  /**
   * Ends `turn` with `error`: only if this.turn is `turn`, clears turn.timer with clearTimeout,
   * sets this.turn = null and this.error = error. Otherwise does nothing.
   */
  private finish(turn: Turn, error: string | null): void {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-finish

```

## Context
Types, constants and the class fields: packages/server/src/chat.ts (whole file). ChatMessage and ChatState: packages/shared/src/chat.ts.

## Tests
packages/server/src/chat.test.ts (all).

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess. Keep the methods inside class ChatSession with their signatures. Never log.
