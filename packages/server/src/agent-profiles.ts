// All that differs between the chat's agents. agent-process.ts holds what they share.
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { AgentToolName } from "@finapp/shared/agent-tools";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import type { ChatAgentId } from "@finapp/shared/chat";

/** The MCP server's name in every agent. */
export const SERVER_NAME = "personalfinapp";

/** The JSON-RPC error code ACP uses for "sign in first". */
const AUTH_REQUIRED = -32000;

/** The fields of an ACP tool call that an agent's structured tool name may be read from. Never the title. */
export type ToolCallInfo = { toolCallId: string; _meta?: unknown };

/** A file of an agent's private folder: `path` is relative to it. */
export type PrivateFile = { path: string; content: string };

export type AgentProfile = {
  /** Names copied from the app's environment when set and not empty. */
  envAllowed: readonly string[];
  /** Variables always set; they win over everything. */
  envFixed: Readonly<Record<string, string>>;
  /**
   * The variable holding the user's API key. If set, the agent needs it and runs in a private
   * folder made for it; if absent (Claude), it runs in agent/.
   */
  keyVariable?: string;
  /** Variables that point into the private folder `dir`. */
  privateEnv?(dir: string): Record<string, string>;
  /** The installed program, run with node. Never found through PATH or npx. */
  bin(): string;
  /** Arguments after the program. */
  args(privateDir: string): string[];
  /** Files to write into the private folder. `instructions` is the text of agent/AGENTS.md. */
  files?(instructions: string): PrivateFile[];
  /** What session/new sends as _meta. */
  sessionMeta?(instructions: string): Record<string, unknown>;
  /** The ACP session mode to set. */
  mode: string;
  /** What a message must not start with: the program would run it as a command. */
  commandPrefixes: readonly string[];
  /** What this agent puts before the name of each of the app's tools. */
  toolPrefix: string;
  /** True if the program's own settings already allow the app's tools, so it never needs to ask. */
  preApproved: boolean;
  /** The structured tool name of a call, if it has one. */
  toolName(call: ToolCallInfo): string | undefined;
  /** Whether a failure of this agent means the user must sign in. */
  isSignInError(error: unknown): boolean;
};

const require = createRequire(import.meta.url);
const installed = (name: string, ...path: string[]) => join(dirname(require.resolve(`${name}/package.json`)), ...path);

/**
 * The adapter's structured tool name: meta.claudeCode.toolName when `meta` is an object,
 * meta.claudeCode is an object and toolName is a string; else undefined. `meta` is untrusted
 * JSON of any shape (null, a string, an array...). Never throws.
 */
export function toolNameFromMeta(meta: unknown): string | undefined {
  if (meta === null || typeof meta !== "object") return undefined;
  const cc = (meta as Record<string, unknown>)["claudeCode"];
  if (cc === null || typeof cc !== "object") return undefined;
  const tn = (cc as Record<string, unknown>)["toolName"];
  if (typeof tn === "string") return tn;
  return undefined;
}

/**
 * Claude's _meta. `instructions` is the text of agent/AGENTS.md.
 * - tools: [] leaves no built-in tools; settingSources ignores the user's settings, hooks and
 *   plugins; strictMcpConfig ignores every other MCP server.
 * - CLAUDE.md files of every parent folder (the user's ~/.claude/CLAUDE.md among them) are
 *   turned off, so AGENTS.md goes in through the system prompt instead.
 * - Remote Control could let another device drive the session, so it is off.
 */
function claudeSessionMeta(instructions: string): Record<string, unknown> {
  return {
    systemPrompt: { append: instructions },
    claudeCode: {
      options: {
        tools: [],
        settingSources: ["project"],
        strictMcpConfig: true,
        persistSession: false,
        env: { CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" },
        settings: { disableRemoteControl: true, remoteControlAtStartup: false },
      },
    },
  };
}

const GEMINI_PREFIX = `mcp_${SERVER_NAME}_`;

/**
 * Gemini CLI 0.74.1's settings, in the private home: no update check, statistics, telemetry,
 * skills, hooks, subagents or parent-folder lookup; only our MCP server; large results kept whole.
 */
const GEMINI_SETTINGS = {
  general: { enableAutoUpdate: false, enableAutoUpdateNotification: false, sessionRetention: { enabled: false } },
  privacy: { usageStatisticsEnabled: false },
  telemetry: { enabled: false },
  security: { auth: { selectedType: "gemini-api-key" }, folderTrust: { enabled: false } },
  context: { fileName: "AGENTS.md", discoveryMaxDirs: 0, memoryBoundaryMarkers: [], includeDirectoryTree: false },
  mcp: { allowed: [SERVER_NAME] },
  tools: { truncateToolOutputThreshold: 0 },
  skills: { enabled: false },
  hooksConfig: { enabled: false },
  experimental: { enableAgents: false },
  advanced: { ignoreLocalEnv: true },
};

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
  const allowList = JSON.stringify(AGENT_TOOL_NAMES.map((n) => GEMINI_PREFIX + n));
  return `[[rule]]
toolName = "*"
decision = "deny"
priority = 1

[[rule]]
toolName = ${allowList}
decision = "allow"
priority = 950
`;
}
// FACTORY:END gemini-policy

// FACTORY:BEGIN gemini-files
/**
 * The files of Gemini's private folder, exactly these four:
 * - "home/.gemini/settings.json": JSON.stringify(GEMINI_SETTINGS)
 * - "home/.gemini/AGENTS.md": `instructions`, unchanged
 * - "home/policy.toml": geminiPolicy()
 * - "work/.gemini/.env": "" (empty). Gemini CLI looks for .gemini/.env in the working directory and
 *   then in every folder above it, the shared temporary directory included, and stops at the first;
 *   ignoreLocalEnv does not prevent it. Such a file could redirect the model's address.
 */
function geminiFiles(instructions: string): PrivateFile[] {
  return [
    { path: "home/.gemini/settings.json", content: JSON.stringify(GEMINI_SETTINGS) },
    { path: "home/.gemini/AGENTS.md", content: instructions },
    { path: "home/policy.toml", content: geminiPolicy() },
    { path: "work/.gemini/.env", content: "" },
  ];
}
// FACTORY:END gemini-files

// FACTORY:BEGIN gemini-tool-name
/**
 * Gemini's structured tool name: its toolCallId is "<registry name>__<call id>". Returns the text
 * before the first "__" of call.toolCallId; undefined if there is no "__", that text is empty, or
 * toolCallId is not a string. Reads nothing else (not _meta, never a title). Never throws.
 */
export function geminiToolName(call: ToolCallInfo): string | undefined {
  if (typeof call.toolCallId !== "string") return undefined;
  const idx = call.toolCallId.indexOf("__");
  if (idx === -1) return undefined;
  const name = call.toolCallId.slice(0, idx);
  if (name === "") return undefined;
  return name;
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
  if (error === null || typeof error !== "object") return false;
  const err = error as Record<string, unknown>;
  const code = err.code;
  const message = err.message;

  if (code === AUTH_REQUIRED || code === 401 || code === 403) return true;

  if (code === 400 && typeof message === "string" && (message.includes("API_KEY_INVALID") || message.includes("API key not valid"))) {
    return true;
  }

  return false;
}
// FACTORY:END gemini-sign-in

export const AGENT_PROFILES: Readonly<Record<ChatAgentId, AgentProfile>> = {
  claude: {
    envAllowed: [
      "HOME", "PATH", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR",
      "CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN",
    ],
    envFixed: {
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
      CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
      ENABLE_TOOL_SEARCH: "false",
    },
    bin: () => installed("@agentclientprotocol/claude-agent-acp", "dist", "index.js"),
    args: () => [],
    sessionMeta: claudeSessionMeta,
    mode: "default",
    commandPrefixes: ["/"],
    toolPrefix: `mcp__${SERVER_NAME}__`,
    preApproved: false,
    toolName: (call) => toolNameFromMeta(call._meta),
    isSignInError: (error) =>
      error !== null && typeof error === "object" && (error as { code?: unknown }).code === AUTH_REQUIRED,
  },
  gemini: {
    envAllowed: ["PATH", "USER", "LOGNAME", "LANG", "LC_ALL", "GEMINI_API_KEY", "GOOGLE_GEMINI_BASE_URL"],
    envFixed: { GEMINI_CLI_NO_RELAUNCH: "true", GEMINI_TELEMETRY_ENABLED: "false", GEMINI_SANDBOX: "false" },
    keyVariable: "GEMINI_API_KEY",
    privateEnv: (dir) => ({
      HOME: join(dir, "home"),
      GEMINI_CLI_HOME: join(dir, "home"),
      TMPDIR: join(dir, "tmp"),
      // These don't exist, so the computer-wide settings files are not read.
      GEMINI_CLI_SYSTEM_SETTINGS_PATH: join(dir, "home", "no-system-settings.json"),
      GEMINI_CLI_SYSTEM_DEFAULTS_PATH: join(dir, "home", "no-system-defaults.json"),
    }),
    bin: () => installed("@google/gemini-cli", "bundle", "gemini.js"),
    args: (dir) => ["--acp", "--policy", join(dir, "home", "policy.toml")],
    files: geminiFiles,
    mode: "default",
    // Gemini CLI also runs "$..." as a command.
    commandPrefixes: ["/", "$"],
    toolPrefix: GEMINI_PREFIX,
    preApproved: true,
    toolName: (call) => geminiToolName(call),
    isSignInError: (error) => isGeminiSignInError(error),
  },
};
