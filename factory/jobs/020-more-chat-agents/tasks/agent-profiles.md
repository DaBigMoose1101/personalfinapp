target: packages/server/src/agent-profiles.ts
markers: gemini-policy, gemini-files, gemini-tool-name, gemini-sign-in

## Functions
```ts
// FACTORY:BEGIN gemini-policy
/**
 * The text of Gemini CLI's policy file (TOML). Two rules, in this order:
 *
 *   [[rule]]
 *   toolName = "*"
 *   decision = "deny"
 *   priority = 1
 *
 *   [[rule]]
 *   toolName = ["mcp_personalfinapp_get_categories", ...]
 *   decision = "allow"
 *   priority = 950
 *
 * The array holds GEMINI_PREFIX + name for every name of AGENT_TOOL_NAMES, in order
 * (JSON.stringify of that array is valid TOML). The deny rule takes every other tool away from the
 * model. Do not use mcpName and do not use any wildcard in the allow rule.
 */
function geminiPolicy(): string {
  throw new Error("not implemented");
}
// FACTORY:END gemini-policy

// FACTORY:BEGIN gemini-files
/**
 * The files of Gemini's private folder, exactly these three:
 * - "home/.gemini/settings.json": JSON.stringify(GEMINI_SETTINGS)
 * - "home/.gemini/AGENTS.md": `instructions`, unchanged
 * - "home/policy.toml": geminiPolicy()
 */
function geminiFiles(instructions: string): PrivateFile[] {
  throw new Error("not implemented");
}
// FACTORY:END gemini-files

// FACTORY:BEGIN gemini-tool-name
/**
 * Gemini's structured tool name: its toolCallId is "<registry name>__<call id>". Returns the text
 * before the first "__" of call.toolCallId; undefined if there is no "__", that text is empty, or
 * toolCallId is not a string. Reads nothing else (not _meta, never a title). Never throws.
 */
export function geminiToolName(call: ToolCallInfo): string | undefined {
  throw new Error("not implemented");
}
// FACTORY:END gemini-tool-name

// FACTORY:BEGIN gemini-sign-in
/**
 * Whether a Gemini failure means the API key is missing or refused. Gemini CLI puts the HTTP status
 * in the ACP error's `code` and the API's JSON error in `message`. True if `error` is an object and
 * - code is AUTH_REQUIRED, 401 or 403 (numbers), or
 * - code is 400 and message is a string containing "API_KEY_INVALID" or "API key not valid".
 * Otherwise false, for any value at all. Never throws.
 */
export function isGeminiSignInError(error: unknown): boolean {
  throw new Error("not implemented");
}
// FACTORY:END gemini-sign-in
```

## Context
In the same file: GEMINI_PREFIX, GEMINI_SETTINGS, AUTH_REQUIRED, types PrivateFile and ToolCallInfo. AGENT_TOOL_NAMES (array of strings) is imported.

## Tests
packages/server/src/agent-profiles.test.ts.

## Constraints
Plain string building for the TOML.
Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
