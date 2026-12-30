target: packages/web/src/ChatSection.tsx
markers: agent-picker

## Functions
```ts
// FACTORY:BEGIN agent-picker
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
  throw new Error("not implemented");
}
// FACTORY:END agent-picker
```

## Context
CHAT_AGENTS, ChatAgentId: packages/shared/src/chat.ts. ReactElement is imported.

## Tests
packages/web/src/chat.test.tsx: "the agent picker (020 AC12)".

## Constraints

Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
