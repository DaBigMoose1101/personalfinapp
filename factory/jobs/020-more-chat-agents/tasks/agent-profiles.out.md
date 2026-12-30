# implement agent-profiles

target: packages/server/src/agent-profiles.ts
markers: gemini-policy, gemini-files, gemini-tool-name, gemini-sign-in

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code, types, constants, and imports I need to work with.

### Tool read_file

```
{"path":"packages/server/src/agent-profiles.ts"}
```

→

```
    1  // All that differs between the chat's agents. agent-process.ts holds what they share.
    2  import { createRequire } from "node:module";
    3  import { dirname, join } from "node:path";
    4  import type { AgentToolName } from "@finapp/shared/agent-tools";
    5  import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
    6  import type { ChatAgentId } from "@finapp/shared/chat";
    7  
    8  /** The MCP server's name in every agent. */
    9  export const SERVER_NAME = "personalfinapp";
   10  
   11  /** The JSON-RPC error code ACP uses for "sign in first". */
   12  const AUTH_REQUIRED = -32000;
   13  
   14  /** The fields of an ACP tool call that an agent's structured tool name may be read from. Never the title. */
   15  export type ToolCallInfo = { toolCallId: string; _meta?: unknown };
   16  
   17  /** A file of an agent's private folder: `path` is relative to it. */
   18  export type PrivateFile = { path: string; content: string };
   19  
   20  export type AgentProfile = {
   21    /** Names copied from the app's environment when set and not empty. */
   22    envAllowed: readonly string[];
   23    /** Variables always set; they win over everything. */
   24    envFixed: Readonly<Record<string, string>>;
   25    /**
   26     * The variable holding the user's API key. If set, the agent needs it and runs in a private
   27     * folder made for it; if absent (Claude), it runs in agent/.
   28     */
   29    keyVariable?: string;
   30    /** Variables that point into the private folder `dir`. */
   31    privateEnv?(dir: string): Record<string, string>;
   32    /** The installed program, run with node. Never found through PATH or npx. */
   33    bin(): string;
   34    /** Arguments after the program. */
   35    args(privateDir: string): string[];
   36    /** Files to write into the private folder. `instructions` is the text of agent/AGENTS.md. */
   37    files?(instructions: string): PrivateFile[];
   38    /** What session/new sends as _meta. */
   39    sessionMeta?(instructions: string): Record<string, unknown>;
   40    /** The ACP session mode to set. */
   41    mode: string;
   42    /** What this agent puts before the name of each of the app's tools. */
   43    toolPrefix: string;
   44    /** True if the program's own settings already allow the app's tools, so it never needs to ask. */
   45    preApproved: boolean;
   46    /** The structured tool name of a call, if it has one. */
   47    toolName(call: ToolCallInfo): string | undefined;
   48    /** Whether a failure of this agent means the user must sign in. */
   49    isSignInError(error: unknown): boolean;
   50  };
   51  
   52  const require = createRequire(import.meta.url);
   53  const installed = (name: string, ...path: string[]) => join(dirname(require.resolve(`${name}/package.json`)), ...path);
   54  
   55  /**
   56   * The adapter's structured tool name: meta.claudeCode.toolName when `meta` is an object,
   57   * meta.claudeCode is an object and toolName is a string; else undefined. `meta` is untrusted
   58   * JSON of any shape (null, a string, an array...). Never throws.
   59   */
   60  export function toolNameFromMeta(meta: unknown): string | undefined {
   61    if (meta === null || typeof meta !== "object") return undefined;
   62    const cc = (meta as Record<string, unknown>)["claudeCode"];
   63    if (cc === null || typeof cc !== "object") return undefined;
   64    const tn = (cc as Record<string, unknown>)["toolName"];
   65    if (typeof tn === "string") return tn;
   66    return undefined;
   67  }
   68  
   69  /**
   70   * Claude's _meta. `instructions` is the text of agent/AGENTS.md.
   71   * - tools: [] leaves no built-in tools; settingSources ignores the user's settings, hooks and
   72   *   plugins; strictMcpConfig ignores every other MCP server.
   73   * - CLAUDE.md files of every parent folder (the user's ~/.claude/CLAUDE.md among them) are
   74   *   turned off, so AGENTS.m
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the file. Let me also check the test file to understand what the tests expect.

### Tool read_file

```
{"path":"packages/server/src/agent-profiles.test.ts"}
```

→

```
    1  // 020: what differs between the agents.
    2  import { existsSync } from "node:fs";
    3  import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
    4  import { CHAT_AGENTS } from "@finapp/shared/chat";
    5  import { describe, expect, it } from "vitest";
    6  import { AGENT_PROFILES, geminiToolName, isGeminiSignInError } from "./agent-profiles.ts";
    7  
    8  const gemini = AGENT_PROFILES.gemini;
    9  
   10  describe("AGENT_PROFILES", () => {
   11    it("has one profile per listed agent, each with an installed program", () => {
   12      expect(Object.keys(AGENT_PROFILES).sort()).toEqual(CHAT_AGENTS.map((a) => a.id).sort());
   13      for (const { id } of CHAT_AGENTS) expect(existsSync(AGENT_PROFILES[id].bin()), id).toBe(true);
   14    });
   15  });
   16  
   17  describe("Gemini's private files", () => {
   18    const files = () => new Map(gemini.files!("INSTRUCTIONS").map((f) => [f.path, f.content]));
   19  
   20    it("are the settings, the instructions and the policy", () => {
   21      expect([...files().keys()].sort()).toEqual(["home/.gemini/AGENTS.md", "home/.gemini/settings.json", "home/policy.toml"]);
   22      expect(files().get("home/.gemini/AGENTS.md")).toBe("INSTRUCTIONS");
   23      expect(gemini.args("/private")).toEqual(["--acp", "--policy", "/private/home/policy.toml"]);
   24    });
   25  
   26    it("turn off saved history, updates, statistics, telemetry, hooks, skills, subagents and parent lookups", () => {
   27      expect(JSON.parse(files().get("home/.gemini/settings.json")!)).toMatchObject({
   28        general: { enableAutoUpdate: false, sessionRetention: { enabled: false } },
   29        privacy: { usageStatisticsEnabled: false },
   30        telemetry: { enabled: false },
   31        context: { fileName: "AGENTS.md", memoryBoundaryMarkers: [] },
   32        mcp: { allowed: ["personalfinapp"] },
   33        tools: { truncateToolOutputThreshold: 0 },
   34        skills: { enabled: false },
   35        hooksConfig: { enabled: false },
   36        experimental: { enableAgents: false },
   37        advanced: { ignoreLocalEnv: true },
   38      });
   39    });
   40  
   41    it("deny every tool but the app's, each named in full", () => {
   42      const allowed = JSON.stringify(AGENT_TOOL_NAMES.map((n) => `mcp_personalfinapp_${n}`));
   43      const lines = files().get("home/policy.toml")!.split("\n").map((l) => l.trim()).filter(Boolean);
   44      expect(lines.slice(0, 5)).toEqual(["[[rule]]", 'toolName = "*"', 'decision = "deny"', "priority = 1", "[[rule]]"]);
   45      expect(lines[5]!.replaceAll(" ", "")).toBe(`toolName=${allowed}`);
   46      expect(lines.slice(6)).toEqual(['decision = "allow"', "priority = 950"]);
   47    });
   48  });
   49  
   50  describe("geminiToolName", () => {
   51    it("is the part of the call id before the first __", () => {
   52      expect(geminiToolName({ toolCallId: "read_file__read_file_1_0" })).toBe("read_file");
   53      expect(geminiToolName({ toolCallId: "a__b__c" })).toBe("a");
   54      expect(gemini.toolName({ toolCallId: "x__1" })).toBe("x");
   55    });
   56  
   57    it.each(["", "read_file", "__1", "a_b"])("is nothing for %j", (toolCallId) => {
   58      expect(geminiToolName({ toolCallId, _meta: { claudeCode: { toolName: "Bash" } } })).toBeUndefined();
   59    });
   60  
   61    it("never throws for a call id that is not text", () => {
   62      for (const toolCallId of [undefined, null, 4, {}]) expect(geminiToolName({ toolCallId: toolCallId as never })).toBeUndefined();
   63    });
   64  });
   65  
   66  describe("isGeminiSignInError", () => {
   67    it.each([
   68      { code: -32000 }, { code: 401 }, { code: 403, message: "denied" },
   69      { code: 400, message: '{"error":{"message":"API key not valid. Please pass a valid API key."}}' },
   70      { code: 400, message: "reason: API_KEY_INVALID" },
   71    ])("is true for %j", (error) => {
   72      expect(isGemini
```

## Turn 3 (tool_calls)

### Thinking

Now I have a complete understanding of what each function needs to do. Let me implement them one by one.

1. **geminiPolicy()**: Builds a TOML string with two rules. The first denies all tools (toolName = "*"), the second allows only the app's tools (list of GEMINI_PREFIX + name for each AGENT_TOOL_NAMES).

2. **geminiFiles(instructions)**: Returns an array of three PrivateFile objects with the specified paths and contents.

3. **geminiToolName(call)**: Extracts the text before the first "__" from call.toolCallId. Returns undefined if no "__", if the text is empty, or if toolCallId is not a string.

4. **isGeminiSignInError(error)**: Checks if the error indicates a sign-in issue based on code and message conditions.

Let me write each function:

### Tool write_function

```
{"marker":"gemini-policy","code":"function geminiPolicy(): string {\n  const allowList = JSON.stringify(AGENT_TOOL_NAMES.map((n) => GEMINI_PREFIX + n));\n  return `[[rule]]\ntoolName = \"*\"\ndecision = \"deny\"\npriority = 1\n\n[[rule]]\ntoolName = ${allowList}\ndecision = \"allow\"\npriority = 950\n`;\n}"}
```

→

```
OK: wrote 30 lines between the gemini-policy markers; still to write: gemini-files, gemini-tool-name, gemini-sign-in
```

### Tool write_function

```
{"marker":"gemini-files","code":"function geminiFiles(instructions: string): PrivateFile[] {\n  return [\n    { path: \"home/.gemini/settings.json\", content: JSON.stringify(GEMINI_SETTINGS) },\n    { path: \"home/.gemini/AGENTS.md\", content: instructions },\n    { path: \"home/policy.toml\", content: geminiPolicy() },\n  ];\n}"}
```

→

```
OK: wrote 13 lines between the gemini-files markers; still to write: gemini-tool-name, gemini-sign-in
```

### Tool write_function

```
{"marker":"gemini-tool-name","code":"export function geminiToolName(call: ToolCallInfo): string | undefined {\n  if (typeof call.toolCallId !== \"string\") return undefined;\n  const idx = call.toolCallId.indexOf(\"__\");\n  if (idx === -1) return undefined;\n  const name = call.toolCallId.slice(0, idx);\n  if (name === \"\") return undefined;\n  return name;\n}"}
```

→

```
OK: wrote 13 lines between the gemini-tool-name markers; still to write: gemini-sign-in
```

### Tool write_function

```
{"marker":"gemini-sign-in","code":"export function isGeminiSignInError(error: unknown): boolean {\n  if (error === null || typeof error !== \"object\") return false;\n  const err = error as Record<string, unknown>;\n  const code = err.code;\n  const message = err.message;\n\n  if (code === AUTH_REQUIRED || code === 401 || code === 403) return true;\n\n  if (code === 400 && typeof message === \"string\" && (message.includes(\"API_KEY_INVALID\") || message.includes(\"API key not valid\"))) {\n    return true;\n  }\n\n  return false;\n}"}
```

→

```
OK: wrote 21 lines between the gemini-sign-in markers; all functions written
```

## Stopped: every marker written
