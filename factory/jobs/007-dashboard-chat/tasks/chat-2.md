target: packages/server/src/chat.ts
markers: chat-run-turn, chat-send, chat-stop, chat-reset, chat-close, create-chat

## Functions
```ts
  // FACTORY:BEGIN chat-run-turn
  /**
   * Answers one message. Never rejects. After every await, if this.turn is no longer `turn`,
   * return without doing anything else (except that a failed start still clears its slot).
   * 1. await turn.slot.agent. If it rejects: if this.slot is turn.slot set this.slot = null
   *    (even when the turn is over, so the next message starts anew); then this.finish(turn,
   *    turn.stopped ? null : error is a SignInError ? SIGN_IN : NOT_STARTED). Return.
   * 2. set turn.prompted = true; const reason = await agent.prompt(text).
   *    this.finish(turn, turn.stopped || reason === "end_turn" ? null : INCOMPLETE).
   * 3. If prompt rejects (and the turn is still current): void this.discard(turn.slot), then
   *    this.finish(turn, turn.stopped ? null : error is a SignInError ? SIGN_IN : UNEXPECTED_EXIT).
   * The error's own message is never stored or logged.
   */
  private async runTurn(turn: Turn, text: string): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-run-turn


  // FACTORY:BEGIN chat-send
  /**
   * Takes a message and returns at once with this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - this.turn is not null: throw new ChatError(BUSY, 409), changing nothing;
   * - this.error = null; this.addMessage({ role: "user", text });
   * - this.slot ??= this.newSlot() (the agent starts on the first message and is reused);
   * - this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
   * - void this.runTurn(this.turn, text); return this.state() (status "working").
   */
  send(text: string): ChatState {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-send


  // FACTORY:BEGIN chat-stop
  /**
   * Stops the current turn and returns this.state(). Does nothing if there is no turn or it is
   * already stopped. Else sets turn.stopped = true and:
   * - if !turn.prompted (the agent is still starting): this.finish(turn, null). The message is
   *   never prompted; the starting agent is kept for the next message.
   * - else: await nothing; call cancel() on the agent (turn.slot.agent.then((a) => a.cancel()),
   *   with any failure ignored), and set turn.timer = setTimeout for STOP_TIMEOUT_MS that does
   *   void this.discard(turn.slot) and this.finish(turn, null).
   */
  stop(): ChatState {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-stop


  // FACTORY:BEGIN chat-reset
  /**
   * New chat. Synchronously (before any await): if there is a turn, clearTimeout(its timer) and
   * set this.turn = null; set this.messages = [] and this.error = null; if there is a slot,
   * const closing = this.discard(slot) (which clears this.slot, so its later events are ignored).
   * Then await that closing and resolve to this.state().
   */
  async reset(): Promise<ChatState> {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-reset


  // FACTORY:BEGIN chat-close
  /**
   * Shuts down, for good: sets this.closed = true; ends any turn with this.finish(turn, null);
   * discards the slot if there is one (also an agent still starting); then
   * await Promise.all([...this.closing]). Safe to call more than once. Never rejects.
   */
  async close(): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END chat-close


// FACTORY:BEGIN create-chat
/** A new, empty chat that starts its agent with `start`: return new ChatSession(start). */
export function createChat(start: StartAgent): Chat {
  throw new Error("not implemented");
}
// FACTORY:END create-chat

```

## Context
Types, constants and the class fields: packages/server/src/chat.ts (whole file). ChatMessage and ChatState: packages/shared/src/chat.ts.

## Tests
packages/server/src/chat.test.ts (all).

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess. Keep the methods inside class ChatSession with their signatures. Never log.
