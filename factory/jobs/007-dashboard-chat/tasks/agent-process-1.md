target: packages/server/src/agent-process.ts
markers: agent-env, our-tool-name, decide-permission, tool-name-from-meta, guard-input, with-deadline, to-chat-error

## Functions
```ts
// FACTORY:BEGIN agent-env
/**
 * The agent process's whole environment: each name in ENV_ALLOWED whose value in `source` is a
 * non-empty string, plus every entry of ENV_FIXED (ENV_FIXED wins). Nothing else passes.
 * Does not change `source`.
 */
export function agentEnv(source: NodeJS.ProcessEnv): Record<string, string> {
  throw new Error("not implemented");
}
// FACTORY:END agent-env


// FACTORY:BEGIN our-tool-name
/**
 * The app's tool named by `toolName`: if it is exactly TOOL_PREFIX followed by one of
 * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined.
 */
export function ourToolName(toolName: string | undefined): AgentToolName | undefined {
  throw new Error("not implemented");
}
// FACTORY:END our-tool-name


// FACTORY:BEGIN decide-permission
/**
 * Answers a permission request. The wanted kind is "allow_once" if ourToolName(toolName) is
 * defined, else "reject_once". Returns { outcome: "selected", optionId } of the first option
 * with exactly that kind, or { outcome: "cancelled" } if there is none. So an "allow_always" or
 * "reject_always" option is never selected.
 */
export function decidePermission(toolName: string | undefined, options: PermissionOption[]): RequestPermissionOutcome {
  throw new Error("not implemented");
}
// FACTORY:END decide-permission


// FACTORY:BEGIN tool-name-from-meta
/**
 * The adapter's structured tool name: meta.claudeCode.toolName when `meta` is an object,
 * meta.claudeCode is an object and toolName is a string; else undefined. `meta` is untrusted
 * JSON of any shape (null, a string, an array...). Never throws.
 */
export function toolNameFromMeta(meta: unknown): string | undefined {
  throw new Error("not implemented");
}
// FACTORY:END tool-name-from-meta


// FACTORY:BEGIN guard-input
/**
 * The user's text as it is safe to give Claude, which otherwise acts on some of it itself:
 * 1. Claude attaches a file for "@<path>". So a space is inserted after every "@" that is not
 *    directly preceded by an ASCII letter or digit (judged on the original text):
 *    text.replace(/(?<![A-Za-z0-9])@/g, "@ "). "a@b.com" stays; "@x" becomes "@ x",
 *    "@@x" becomes "@ @ x", '@"x"' becomes '@ "x"'.
 * 2. Claude and the adapter run "/..." as commands (/plugin, /remote-control), even after
 *    leading spaces. So if the result, after trimStart(), starts with "/", return
 *    "Message: " + result.
 */
export function guardInput(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END guard-input


// FACTORY:BEGIN with-deadline
/**
 * Settles as `promise` does, but rejects with new Error("timed out") if it has not settled
 * within `ms` milliseconds. The timer is cleared when the promise settles first. A later
 * rejection of `promise` is never unhandled.
 */
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  throw new Error("not implemented");
}
// FACTORY:END with-deadline


// FACTORY:BEGIN to-chat-error
/**
 * The error startClaude or prompt() rejects with, given any thrown value: if it is an object
 * whose `code` is AUTH_REQUIRED, new SignInError(SIGN_IN); else new ChatError(NOT_STARTED).
 * Nothing of the original error (message, data, cause) is kept. Never throws.
 */
export function toChatError(error: unknown): ChatError {
  throw new Error("not implemented");
}
// FACTORY:END to-chat-error

```

## Context
Constants and imports: packages/server/src/agent-process.ts lines 1-55. ChatError, SignInError: packages/server/src/chat.ts lines 1-20. AGENT_TOOL_NAMES: packages/shared/src/agent-tools.ts.
PermissionOption is { optionId: string; name: string; kind: 'allow_once'|'allow_always'|'reject_once'|'reject_always' }.

## Tests
packages/server/src/agent-process.test.ts: describe blocks 'agentEnv', 'ourToolName and decidePermission', 'toolNameFromMeta', 'guardInput', 'withDeadline', 'toChatError'.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess.
