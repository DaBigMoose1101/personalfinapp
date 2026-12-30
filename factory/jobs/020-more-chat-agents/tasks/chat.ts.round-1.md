target: packages/server/src/chat.ts
markers: chat-send

## Failing function (current code)
```ts
  // FACTORY:BEGIN chat-send
  /**
   * Takes a message for `agent`, the one the sender was shown, and returns at once with
   * this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - agent !== this.agent: throw new ChatError(AGENT_CHANGED, 409), changing nothing;
   * - this.turn is not null: throw new ChatError(BUSY, 409), changing nothing;
   * - this.error = null; this.addMessage({ role: "user", text });
   * - this.slot ??= this.newSlot() (the agent starts on the first message and is reused);
   * - this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
   * - void this.runTurn(this.turn, text); return this.state() (status "working").
   */
  send(text: string, agent: ChatAgentId): ChatState {
    if (this.closed) {
      throw new ChatError(CLOSED, 409);
    }
    if (this.turn !== null) {
      throw new ChatError(chatMessages(this.agent).busy, 409);
    }
    this.error = null;
    this.addMessage({ role: "user", text });
    if (this.slot === null) {
      this.slot = this.newSlot();
    }
    this.turn = { slot: this.slot, prompted: false, stopped: false, timer: undefined };
    void this.runTurn(this.turn, text);
    return this.state();
  }
  // FACTORY:END chat-send
```

## Diagnosis and fixes
The method ignores `agent`. 1. After the `this.closed` check and before the `this.turn` check: if `agent !== this.agent`, throw new ChatError(AGENT_CHANGED, 409).

## Context
Do not read any file; everything needed is here. All names used are already imported.
AGENT_CHANGED is a constant declared in the same file.

## Tests
/home/porter/personalfinapp/.worktrees/020-more-chat-agents/packages/server/src/chat.test.ts

## Constraints
Keep the signature and doc comment. Change only what is listed. No new top-level functions.
