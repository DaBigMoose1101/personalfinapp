target: packages/web/src/chat.ts
markers: use-chat-select

## Functions
```ts
  // FACTORY:BEGIN use-chat-select
  /**
   * Chooses the agent: POST "/api/chat/agent" with { agent }, applied by the same rules as reset()
   * (no request without a token or signal; take the request number and clearTimer() before the
   * await; after it, do nothing if the signal is aborted, else applyResult).
   */
  async function select(agent: ChatAgentId): Promise<void> {
    throw new Error("not implemented");
  }
  // FACTORY:END use-chat-select
```

## Context
The function is nested in useChat in the same file; see its reset() just above for the exact pattern (token, abortControllerRef, requestNumberRef, clearTimer, requestChat, applyResult).

## Tests
packages/web/src/chat.test.tsx: "the agent picker (020 AC12)".

## Constraints

Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
