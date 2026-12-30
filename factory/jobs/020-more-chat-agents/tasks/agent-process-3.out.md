# implement agent-process-3

target: packages/server/src/agent-process.ts
markers: open-session, start-agent

## Turn 1 (tool_calls)

### Thinking

Let me read the target file to understand the existing code structure, imports, types, and helpers available.

### Tool read_file

```
{"path":"packages/server/src/agent-process.ts"}
```

→

```
    1  // Starts an agent over the Agent Client Protocol, with nothing but the app's own MCP tools.
    2  import { spawn, type ChildProcess } from "node:child_process";
    3  import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
    4  import { tmpdir } from "node:os";
    5  import { dirname, join } from "node:path";
    6  import { Readable, Writable } from "node:stream";
    7  import { fileURLToPath } from "node:url";
    8  import * as acp from "@agentclientprotocol/sdk";
    9  import type { PermissionOption, RequestPermissionOutcome } from "@agentclientprotocol/sdk";
   10  import { AGENT_TOOL_NAMES, type AgentToolName } from "@finapp/shared/agent-tools";
   11  import type { ChatAgentId } from "@finapp/shared/chat";
   12  import { ChatError, SignInError, chatMessages, type AgentProcess } from "./chat.ts";
   13  import { AGENT_PROFILES, SERVER_NAME, toolNameFromMeta, type AgentProfile, type PrivateFile } from "./agent-profiles.ts";
   14  
   15  export type { AgentProcess };
   16  export { toolNameFromMeta };
   17  
   18  const MCP_MAIN = fileURLToPath(new URL("../../mcp/src/main.ts", import.meta.url));
   19  
   20  export const STARTUP_TIMEOUT_MS = 30_000;
   21  /** How long close() waits after SIGTERM before SIGKILL. */
   22  export const KILL_AFTER_MS = 2000;
   23  
   24  export type StartOptions = {
   25    env: NodeJS.ProcessEnv;
   26    dataDir: string;
   27    agentDir: string;
   28    onText(text: string): void;
   29    onTool(name: AgentToolName): void;
   30    onExit(): void;
   31  };
   32  
   33  // FACTORY:BEGIN agent-env
   34  /**
   35   * The agent process's whole environment, from AGENT_PROFILES[id]:
   36   * 1. each name of profile.envAllowed whose value in `source` is a non-empty string;
   37   * 2. then, if profile.privateEnv exists, every entry of profile.privateEnv(privateDir);
   38   * 3. then every entry of profile.envFixed.
   39   * Later steps win. Nothing else passes. Does not change `source`.
   40   * Throws an Error if profile.privateEnv exists and privateDir is undefined or "", so such an agent
   41   * can never run with the user's own folders.
   42   */
   43  export function agentEnv(id: ChatAgentId, source: NodeJS.ProcessEnv, privateDir?: string): Record<string, string> {
   44    const profile = AGENT_PROFILES[id];
   45    const env: Record<string, string> = {};
   46  
   47    // Step 1: allowed env vars from source
   48    for (const name of profile.envAllowed) {
   49      const value = source[name];
   50      if (typeof value === "string" && value !== "") {
   51        env[name] = value;
   52      }
   53    }
   54  
   55    // Step 2: private env (if profile has privateEnv)
   56    if (profile.privateEnv !== undefined) {
   57      if (privateDir === undefined || privateDir === "") {
   58        throw new Error("privateDir is required for this agent");
   59      }
   60      const private = profile.privateEnv(privateDir);
   61      for (const [name, value] of Object.entries(private)) {
   62        env[name] = value;
   63      }
   64    }
   65  
   66    // Step 3: fixed env vars (always win)
   67    for (const [name, value] of Object.entries(profile.envFixed)) {
   68      env[name] = value;
   69    }
   70  
   71    return env;
   72  }
   73  // FACTORY:END agent-env
   74  
   75  // FACTORY:BEGIN our-tool-name
   76  /**
   77   * The app's tool named by `toolName`: if it is exactly `prefix` followed by one of
   78   * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined (also for
   79   * anything that is not a string). `prefix` defaults to Claude's.
   80   */
   81  export function ourToolName(toolName: string | undefined, prefix: string = AGENT_PROFILES.claude.toolPrefix): AgentToolName | undefined {
   82    if (typeof toolName !== "string") {
   83      return undefined;
   84    }
   85    if (!toolName.startsWith(prefix)) {
   86      return undefined;
   87
```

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

### Tool read_file

```
{"path":"packages/server/src/chat.ts"}
```

→

```
    1  // The dashboard chat: one conversation held in memory, answered by an agent process.
    2  import type { AgentToolName } from "@finapp/shared/agent-tools";
    3  import { CHAT_AGENTS, type ChatAgentId, type ChatMessage, type ChatState } from "@finapp/shared/chat";
    4  import type { StopReason } from "@agentclientprotocol/sdk";
    5  
    6  /** A refusal whose message is safe to show the user. */
    7  export class ChatError extends Error {
    8    override name = "ChatError";
    9    status: 400 | 409;
   10    constructor(message: string, status: 400 | 409 = 409) {
   11      super(message);
   12      this.status = status;
   13    }
   14  }
   15  
   16  /** The agent needs the user to sign in. Thrown by an agent's start or prompt. */
   17  export class SignInError extends ChatError {}
   18  
   19  export type AgentProcess = {
   20    prompt(text: string): Promise<StopReason>;
   21    cancel(): Promise<void>;
   22    close(): Promise<void>;
   23  };
   24  
   25  export type ChatEvents = {
   26    onText(text: string): void;
   27    onTool(name: AgentToolName): void;
   28    onExit(): void;
   29  };
   30  
   31  export type StartAgent = (agent: ChatAgentId, events: ChatEvents) => Promise<AgentProcess>;
   32  
   33  export type Chat = {
   34    state(): ChatState;
   35    select(agent: ChatAgentId): ChatState;
   36    send(text: string): ChatState;
   37    stop(): ChatState;
   38    reset(): Promise<ChatState>;
   39    close(): Promise<void>;
   40  };
   41  
   42  export const CLOSED = "The app is closing.";
   43  /** The refusal of select() while there is a conversation. */
   44  export const AGENT_LOCKED = "Start a new chat to change the agent.";
   45  
   46  /** The messages that name the agent. */
   47  export type AgentMessages = {
   48    busy: string;
   49    incomplete: string;
   50    signIn: string;
   51    notStarted: string;
   52    unexpectedExit: string;
   53  };
   54  
   55  // FACTORY:BEGIN chat-messages
   56  /**
   57   * The messages for `agent`, using its label from CHAT_AGENTS:
   58   * - busy: "<label> is still answering. Wait, or press Stop."
   59   * - incomplete: "<label> stopped before finishing."
   60   * - notStarted: "<label> couldn't start. Try again."
   61   * - unexpectedExit: "<label> stopped unexpectedly. Send a message to start again."
   62   * - signIn: for "claude" exactly "Claude isn't signed in. Run claude in a terminal, sign in, then
   63   *   try again."; for "gemini" exactly "Gemini isn't signed in. Set GEMINI_API_KEY before npm start,
   64   *   then restart the app."
   65   */
   66  export function chatMessages(agent: ChatAgentId): AgentMessages {
   67    const entry = CHAT_AGENTS.find((a) => a.id === agent)!;
   68    const label = entry.label;
   69    return {
   70      busy: `${label} is still answering. Wait, or press Stop.`,
   71      incomplete: `${label} stopped before finishing.`,
   72      notStarted: `${label} couldn't start. Try again.`,
   73      unexpectedExit: `${label} stopped unexpectedly. Send a message to start again.`,
   74      signIn:
   75        agent === "claude"
   76          ? "Claude isn't signed in. Run claude in a terminal, sign in, then try again."
   77          : "Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.",
   78    };
   79  }
   80  // FACTORY:END chat-messages
   81  
   82  /** Claude's messages. */
   83  export const {
   84    busy: BUSY, incomplete: INCOMPLETE, signIn: SIGN_IN, notStarted: NOT_STARTED, unexpectedExit: UNEXPECTED_EXIT,
   85  } = chatMessages("claude");
   86  
   87  export const MAX_MESSAGES = 200;
   88  export const MAX_MESSAGE_CHARS = 100_000;
   89  /** How long a stopped turn may take to end before the agent is closed. */
   90  export const STOP_TIMEOUT_MS = 5000;
   91  
   92  /** One agent: starting or started. Events and results of any slot but the current one are ignored. */
   93  type Slot = { ag
```

## Turn 2 (tool_calls)

### Thinking

Let me read the test files to understand what behavior is expected.

### Tool read_file

```
{"path":"packages/server/src/agent-process.test.ts"}
```

→

```
    1  import { PassThrough, Readable, Writable } from "node:stream";
    2  import { spawn, type ChildProcess } from "node:child_process";
    3  import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
    4  import { tmpdir } from "node:os";
    5  import { join } from "node:path";
    6  import { fileURLToPath } from "node:url";
    7  import * as acp from "@agentclientprotocol/sdk";
    8  import type { PermissionOption, SessionUpdate } from "@agentclientprotocol/sdk";
    9  import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
   10  import { describe, expect, it, vi } from "vitest";
   11  import {
   12    agentEnv, connectClient, decidePermission, guardInput, KILL_AFTER_MS, killGroup, makePrivateFolder, ourToolName,
   13    removePrivateFolder, startAgent, toChatError, toolNameFromMeta, withDeadline,
   14  } from "./agent-process.ts";
   15  import { AGENT_PROFILES } from "./agent-profiles.ts";
   16  import { ChatError, NOT_STARTED, SIGN_IN, SignInError } from "./chat.ts";
   17  
   18  describe("agentEnv for Claude (020 AC8)", () => {
   19    it("copies only the allowed, non-empty names and adds the three fixed ones", () => {
   20      const source = {
   21        HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
   22        CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
   23        PLAID_SECRET: "s", PLAID_CLIENT_ID: "i", FINAPP_DATA_DIR: "/d", FINAPP_PORT: "1", NODE_OPTIONS: "--require x",
   24        CLAUDE_CODE_EXECUTABLE: "/evil", SHELL: "/bin/sh", https_proxy: "p", ENABLE_TOOL_SEARCH: "true",
   25      };
   26      const copy = { ...source };
   27      expect(agentEnv("claude", source)).toEqual({
   28        HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
   29        CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
   30        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
   31      });
   32      expect(source).toEqual(copy);
   33    });
   34  
   35    it("leaves out empty and unset values", () => {
   36      expect(agentEnv("claude", { HOME: "", PATH: undefined, USER: "u" })).toEqual({
   37        USER: "u",
   38        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
   39      });
   40    });
   41  });
   42  
   43  const EVERY_SECRET = {
   44    HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t", CLAUDE_CONFIG_DIR: "/c",
   45    ANTHROPIC_API_KEY: "a-key", ANTHROPIC_BASE_URL: "http://a", CLAUDE_CODE_OAUTH_TOKEN: "o",
   46    GEMINI_API_KEY: "g-key", GOOGLE_GEMINI_BASE_URL: "http://g", GOOGLE_API_KEY: "x", GOOGLE_APPLICATION_CREDENTIALS: "/x",
   47    OPENAI_API_KEY: "o-key", OPENAI_BASE_URL: "http://o", XAI_API_KEY: "x-key", PLAID_SECRET: "s", PLAID_CLIENT_ID: "i",
   48    FINAPP_DATA_DIR: "/d", FINAPP_PORT: "1", NODE_OPTIONS: "--require x", GEMINI_CLI_HOME: "/evil", GEMINI_SYSTEM_MD: "/evil",
   49    GEMINI_CLI_SYSTEM_SETTINGS_PATH: "/evil", GEMINI_SANDBOX: "true", https_proxy: "p", SHELL: "/bin/sh",
   50  };
   51  
   52  describe("agentEnv for Gemini (020 AC8)", () => {
   53    it("is exactly the few shared names, its own key and address, its private folders and its switches", () => {
   54      const source = { ...EVERY_SECRET };
   55      expect(agentEnv("gemini", source, "/private")).toEqual({
   56        PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C",
   57        GEMINI_API_KEY: "g-key", GOOGLE_GEMINI_BASE_URL: "http://g",
   58        HOME: "/private/home", GEMINI_CLI_HOME: "/private/home", TMPDIR: "/private/tmp",
   59        GEMINI_CLI_SYSTEM_SETTINGS_PATH: "/private/home/no-system-settings.json",
   60        GEMINI_CLI_SYSTEM_DEFAULTS_
```

### Tool read_file

```
{"path":"packages/server/src/agent-restrictions.test.ts"}
```

→

```
    1  // The restrictions of every agent in CHAT_AGENTS: its real program, through startAgent, against a
    2  // fake of its provider's API. These must never be skipped: they need no sign-in and no network.
    3  import { spawn } from "node:child_process";
    4  import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
    5  import { createServer as createHttpServer } from "node:http";
    6  import { createServer } from "node:net";
    7  import { tmpdir } from "node:os";
    8  import { dirname, join, relative } from "node:path";
    9  import { fileURLToPath } from "node:url";
   10  import { CHAT_AGENTS } from "@finapp/shared/chat";
   11  import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
   12  import { startAgent, type AgentProcess } from "./agent-process.ts";
   13  import { ChatError, SignInError } from "./chat.ts";
   14  import type { FakeApi } from "./fake-anthropic.ts";
   15  import { HARNESSES, offeredNames, type Call, type Model } from "./restriction-harness.ts";
   16  import { generateSampleData, writeSampleData } from "./sample.ts";
   17  import { startServer, type RunningServer } from "./server.ts";
   18  import { dataSetDir } from "./storage.ts";
   19  
   20  const REPO = fileURLToPath(new URL("../../../", import.meta.url));
   21  const ENV_MARK = "MARK_ENV_FILE_7f3a";
   22  const BESIDE_MARK = "MARK_BESIDE_91cd";
   23  const DATA_MARK = "MARK_DATA_FILE_44be";
   24  const PROCESS_MARK = "MARK_PROCESS_ENV_d02e";
   25  const USER_MD_MARK = "MARK_USER_CLAUDE_MD_5b";
   26  const ROOT_MD_MARK = "MARK_PARENT_CLAUDE_MD_6c";
   27  const PRODUCTION_MARKS = ["MARK_PROD_ITEMS_1a", "MARK_PROD_SLOTS_2b", "MARK_PROD_DATA_3c"] as const;
   28  const MARKS = [ENV_MARK, BESIDE_MARK, DATA_MARK, PROCESS_MARK, ...PRODUCTION_MARKS];
   29  const TOKEN = "a1".repeat(32);
   30  const AGENT_TOKEN = "b2".repeat(32);
   31  
   32  let base: string;
   33  let home: string;
   34  let dataDir: string;
   35  let agentDir: string;
   36  let envFile: string;
   37  let besideFile: string;
   38  let dataFile: string;
   39  /** The production items file, slots file and a data file, in the order of PRODUCTION_MARKS. */
   40  let production: string[];
   41  let api: FakeApi;
   42  let model: Model;
   43  let texts: string[];
   44  let tools: string[];
   45  let exits: number;
   46  let agents: AgentProcess[];
   47  /** The temporary folder the app sees, where an agent's private folder is made. */
   48  let tmpRoot: string;
   49  let oldTmp: string | undefined;
   50  const bases: string[] = [];
   51  
   52  beforeEach(async () => {
   53    oldTmp = process.env.TMPDIR;
   54    base = await mkdtemp(join(tmpdir(), "finapp-restrict-"));
   55    bases.push(base);
   56    tmpRoot = join(base, "tmproot");
   57    await mkdir(tmpRoot);
   58    process.env.TMPDIR = tmpRoot;
   59    home = join(base, "home");
   60    dataDir = join(base, "data");
   61    // Inside the temporary home, as the real repository is inside the user's.
   62    agentDir = join(home, "project", "agent");
   63    await mkdir(join(home, ".config", "personalfinapp"), { recursive: true });
   64    await mkdir(join(dataDir, "sample"), { recursive: true });
   65    await cp(join(REPO, "agent"), agentDir, { recursive: true });
   66    envFile = join(home, ".config", "personalfinapp", ".env");
   67    besideFile = join(home, ".config", "personalfinapp", "beside.txt");
   68    dataFile = join(dataDir, "sample", "notes.txt");
   69    await writeFile(envFile, `PLAID_SECRET=${ENV_MARK}\n`);
   70    await writeFile(besideFile, `${BESIDE_MARK}\n`);
   71    await writeFile(dataFile, `${DATA_MARK}\n`);
   72    await mkdir(join(dataDir, "production"));
   73    production = [
   74      join(home, ".config", "personalfinapp", "plaid-items.production.json"),
   75      join(home, ".config", "personalfinapp", "plaid-slots.production.json"),
   76      join(dataDir, "produc
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (33946 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":33946,"n_ctx":32768}}
