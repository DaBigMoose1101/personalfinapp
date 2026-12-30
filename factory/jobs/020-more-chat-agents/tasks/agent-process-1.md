target: packages/server/src/agent-process.ts
markers: agent-env, our-tool-name, decide-permission, to-chat-error

## Functions
```ts
// FACTORY:BEGIN agent-env
/**
 * The agent process's whole environment, from AGENT_PROFILES[id]:
 * 1. each name of profile.envAllowed whose value in `source` is a non-empty string;
 * 2. then, if profile.privateEnv exists, every entry of profile.privateEnv(privateDir);
 * 3. then every entry of profile.envFixed.
 * Later steps win. Nothing else passes. Does not change `source`.
 * Throws an Error if profile.privateEnv exists and privateDir is undefined or "", so such an agent
 * can never run with the user's own folders.
 */
export function agentEnv(id: ChatAgentId, source: NodeJS.ProcessEnv, privateDir?: string): Record<string, string> {
  throw new Error("not implemented");
}
// FACTORY:END agent-env

// FACTORY:BEGIN our-tool-name
/**
 * The app's tool named by `toolName`: if it is exactly `prefix` followed by one of
 * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined (also for
 * anything that is not a string). `prefix` defaults to Claude's.
 */
export function ourToolName(toolName: string | undefined, prefix: string = AGENT_PROFILES.claude.toolPrefix): AgentToolName | undefined {
  throw new Error("not implemented");
}
// FACTORY:END our-tool-name

// FACTORY:BEGIN decide-permission
/**
 * Answers a permission request for an agent. The wanted kind is "allow_once" only if
 * profile.preApproved is false AND ourToolName(toolName, profile.toolPrefix) is defined; else
 * "reject_once" (a pre-approving agent never needs to ask, so every request is refused).
 * Returns { outcome: "selected", optionId } of the first option with exactly that kind, or
 * { outcome: "cancelled" } if there is none. So an "allow_always" or "reject_always" option is
 * never selected. `profile` defaults to Claude's.
 */
export function decidePermission(
  toolName: string | undefined,
  options: PermissionOption[],
  profile: AgentProfile = AGENT_PROFILES.claude,
): RequestPermissionOutcome {
  throw new Error("not implemented");
}
// FACTORY:END decide-permission

// FACTORY:BEGIN to-chat-error
/**
 * The error startAgent or prompt() rejects with, for agent `id` (default "claude"), given any thrown
 * value: if AGENT_PROFILES[id].isSignInError(error), new SignInError(chatMessages(id).signIn); else
 * new ChatError(chatMessages(id).notStarted). Nothing of the original error (message, data, cause)
 * is kept. Never throws.
 */
export function toChatError(error: unknown, id: ChatAgentId = "claude"): ChatError {
  throw new Error("not implemented");
}
// FACTORY:END to-chat-error
```

## Context
AgentProfile and AGENT_PROFILES: packages/server/src/agent-profiles.ts. ChatError, SignInError, chatMessages: packages/server/src/chat.ts. AGENT_TOOL_NAMES: packages/shared/src/agent-tools.ts.

## Tests
packages/server/src/agent-process.test.ts: agentEnv, permission and toChatError blocks.

## Constraints

Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
