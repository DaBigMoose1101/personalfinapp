target: packages/server/src/chat.ts
markers: chat-messages, select

## Functions
```ts
// FACTORY:BEGIN chat-messages
/**
 * The messages for `agent`, using its label from CHAT_AGENTS:
 * - busy: "<label> is still answering. Wait, or press Stop."
 * - incomplete: "<label> stopped before finishing."
 * - notStarted: "<label> couldn't start. Try again."
 * - unexpectedExit: "<label> stopped unexpectedly. Send a message to start again."
 * - signIn: for "claude" exactly "Claude isn't signed in. Run claude in a terminal, sign in, then
 *   try again."; for "gemini" exactly "Gemini isn't signed in. Set GEMINI_API_KEY before npm start,
 *   then restart the app."
 */
export function chatMessages(agent: ChatAgentId): AgentMessages {
  throw new Error("not implemented");
}
// FACTORY:END chat-messages

  // FACTORY:BEGIN select
  /**
   * Chooses the agent and returns this.state(). In order:
   * - this.closed: throw new ChatError(CLOSED, 409);
   * - agent === this.agent: return this.state(), changing nothing (even while working);
   * - this.turn is not null, or this.messages is not empty: throw new ChatError(AGENT_LOCKED, 409),
   *   changing nothing;
   * - else: this.agent = agent, this.error = null, and if this.slot is not null
   *   void this.discard(this.slot). Nothing is started until send().
   * reset() keeps the chosen agent.
   */
  select(agent: ChatAgentId): ChatState {
    throw new Error("not implemented");
  }
  // FACTORY:END select
```

## Context
CHAT_AGENTS and ChatAgentId: packages/shared/src/chat.ts. select is a method of class ChatSession in the same file: fields this.closed, this.agent, this.turn, this.messages, this.error, this.slot; methods this.state(), this.discard(slot). ChatError, CLOSED, AGENT_LOCKED are declared above.

## Tests
packages/server/src/chat.test.ts: "chatMessages (020 AC10)", "select (020 AC10)".

## Constraints
chatMessages is called while the module loads, so it may use only CHAT_AGENTS and its argument.
Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
