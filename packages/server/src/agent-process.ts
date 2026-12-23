// Starts Claude over the Agent Client Protocol, with nothing but the app's own MCP tools.
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import * as acp from "@agentclientprotocol/sdk";
import type { PermissionOption, RequestPermissionOutcome } from "@agentclientprotocol/sdk";
import { AGENT_TOOL_NAMES, type AgentToolName } from "@finapp/shared/agent-tools";
import { ChatError, SignInError, NOT_STARTED, SIGN_IN, type AgentProcess } from "./chat.ts";

export type { AgentProcess };

/** The only variables the agent process gets from the app's environment. */
const ENV_ALLOWED = [
  "HOME", "PATH", "USER", "LOGNAME", "LANG", "LC_ALL", "TMPDIR",
  "CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_OAUTH_TOKEN",
] as const;

const ENV_FIXED = {
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1",
  ENABLE_TOOL_SEARCH: "false",
};

const SERVER_NAME = "personalfinapp";
const TOOL_PREFIX = `mcp__${SERVER_NAME}__`;
const MCP_MAIN = fileURLToPath(new URL("../../mcp/src/main.ts", import.meta.url));

export const STARTUP_TIMEOUT_MS = 30_000;
/** How long close() waits after SIGTERM before SIGKILL. */
export const KILL_AFTER_MS = 2000;
/** The JSON-RPC error code ACP uses for "sign in first". */
const AUTH_REQUIRED = -32000;

export type StartOptions = {
  env: NodeJS.ProcessEnv;
  dataDir: string;
  agentDir: string;
  onText(text: string): void;
  onTool(name: AgentToolName): void;
  onExit(): void;
};

// FACTORY:BEGIN agent-env
/**
 * The agent process's whole environment: each name in ENV_ALLOWED whose value in `source` is a
 * non-empty string, plus every entry of ENV_FIXED (ENV_FIXED wins). Nothing else passes.
 * Does not change `source`.
 */
export function agentEnv(source: NodeJS.ProcessEnv): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ENV_ALLOWED) {
    const value = source[key];
    if (typeof value === "string" && value !== "") {
      result[key] = value;
    }
  }
  for (const [key, value] of Object.entries(ENV_FIXED)) {
    result[key] = value;
  }
  return result;
}
// FACTORY:END agent-env

// FACTORY:BEGIN our-tool-name
/**
 * The app's tool named by `toolName`: if it is exactly TOOL_PREFIX followed by one of
 * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined.
 */
export function ourToolName(toolName: string | undefined): AgentToolName | undefined {
  if (typeof toolName !== "string") return undefined;
  if (!toolName.startsWith(TOOL_PREFIX)) return undefined;
  const suffix = toolName.slice(TOOL_PREFIX.length);
  if ((AGENT_TOOL_NAMES as readonly string[]).includes(suffix)) {
    return suffix as AgentToolName;
  }
  return undefined;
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
  const kind = ourToolName(toolName) !== undefined ? "allow_once" : "reject_once";
  const found = options.find((o) => o.kind === kind);
  if (found) return { outcome: "selected", optionId: found.optionId };
  return { outcome: "cancelled" };
}
// FACTORY:END decide-permission

// FACTORY:BEGIN tool-name-from-meta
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
  let result = text.replace(/(?<![A-Za-z0-9])@/g, "@ ");
  if (result.trimStart().startsWith("/")) {
    result = "Message: " + result;
  }
  return result;
}
// FACTORY:END guard-input

/**
 * What session/new sends as _meta. `instructions` is the text of agent/AGENTS.md.
 * - tools: [] leaves no built-in tools; settingSources ignores the user's settings, hooks and
 *   plugins; strictMcpConfig ignores every other MCP server.
 * - CLAUDE.md files of every parent folder (the user's ~/.claude/CLAUDE.md among them) are
 *   turned off, so AGENTS.md goes in through the system prompt instead.
 * - Remote Control could let another device drive the session, so it is off.
 */
function sessionMeta(instructions: string): Record<string, unknown> {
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

// FACTORY:BEGIN with-deadline
/**
 * Settles as `promise` does, but rejects with new Error("timed out") if it has not settled
 * within `ms` milliseconds. The timer is cleared when the promise settles first. A later
 * rejection of `promise` is never unhandled.
 */
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), ms);
  });
  // Catch the original promise to prevent unhandled rejection if it fails after timeout
  promise.catch(() => {});
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}
// FACTORY:END with-deadline

// FACTORY:BEGIN to-chat-error
/**
 * The error startClaude or prompt() rejects with, given any thrown value: if it is an object
 * whose `code` is AUTH_REQUIRED, new SignInError(SIGN_IN); else new ChatError(NOT_STARTED).
 * Nothing of the original error (message, data, cause) is kept. Never throws.
 */
export function toChatError(error: unknown): ChatError {
  if (
    error !== null &&
    typeof error === "object" &&
    (error as Record<string, unknown>)["code"] === AUTH_REQUIRED
  ) {
    return new SignInError(SIGN_IN);
  }
  return new ChatError(NOT_STARTED);
}
// FACTORY:END to-chat-error

// FACTORY:BEGIN spawn-adapter
/**
 * Starts the installed adapter as a child process, never through npx, PATH or a shell:
 * spawn(process.execPath, [bin], { cwd: agentDir, env: agentEnv(env), detached: true,
 * stdio: ["pipe", "pipe", "ignore"] }). `bin` is join(dirname(require.resolve(
 * "@agentclientprotocol/claude-agent-acp/package.json")), "dist", "index.js") with
 * require = createRequire(import.meta.url). Adds listeners that ignore "error" on the child and
 * on child.stdin, so a failed spawn or a closed pipe never crashes the app.
 */
function spawnAdapter(env: NodeJS.ProcessEnv, agentDir: string): ChildProcess {
  const require = createRequire(import.meta.url);
  const bin = join(
    dirname(require.resolve("@agentclientprotocol/claude-agent-acp/package.json")),
    "dist",
    "index.js",
  );
  const child = spawn(process.execPath, [bin], {
    cwd: agentDir,
    env: agentEnv(env),
    detached: true,
    stdio: ["pipe", "pipe", "ignore"] as const,
  });
  child.on("error", () => {});
  child.stdin?.on("error", () => {});
  return child;
}
// FACTORY:END spawn-adapter

// FACTORY:BEGIN kill-group
/**
 * Ends the child and everything it started (it leads its own process group). Never rejects.
 * If child.pid is undefined (the spawn failed), resolves at once. Otherwise:
 * process.kill(-pid, "SIGTERM"), then check every 50 ms with process.kill(-pid, 0) until it
 * throws (the group is gone) — then resolve. If the group is still there after KILL_AFTER_MS,
 * process.kill(-pid, "SIGKILL") and resolve once it is gone (or after one more second).
 * Every process.kill is in try/catch. Once it resolves, no timer or interval is left: the group
 * id may be reused, so nothing may signal it later.
 */
export function killGroup(child: ChildProcess): Promise<void> {
  return new Promise<void>((resolve) => {
    if (child.pid === undefined) {
      resolve();
      return;
    }

    const pid = child.pid;

    try {
      process.kill(-pid, "SIGTERM");
    } catch {
      // ignore
    }

    let check: ReturnType<typeof setInterval> | undefined;
    let killTimeout: ReturnType<typeof setTimeout> | undefined;

    check = setInterval(() => {
      try {
        process.kill(-pid, 0);
      } catch {
        clearInterval(check as ReturnType<typeof setInterval>);
        if (killTimeout) {
          clearTimeout(killTimeout);
        }
        resolve();
        return;
      }
    }, 50);

    killTimeout = setTimeout(() => {
      clearInterval(check as ReturnType<typeof setInterval>);
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        if (killTimeout) {
          clearTimeout(killTimeout);
        }
        resolve();
        return;
      }
      killTimeout = setTimeout(() => {
        resolve();
      }, 1000);
    }, KILL_AFTER_MS);
  });
}
// FACTORY:END kill-group

// FACTORY:BEGIN connect-client
/**
 * The ACP connection to the child:
 * app.connect(acp.ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!) as
 * ReadableStream<Uint8Array>)), where app = acp.client() with exactly these two handlers (none
 * for files or terminals, so those get "method not found"):
 * - .onNotification(acp.methods.client.session.update, ({ params }) => ...), on params.update:
 *   - sessionUpdate "agent_message_chunk" with content.type "text": events.onText(content.text);
 *   - sessionUpdate "tool_call" or "tool_call_update": name = toolNameFromMeta(update._meta).
 *     If name is a string, remember it in a Map by update.toolCallId. If ourToolName(name) is
 *     defined and this id has not been reported before (a Set), events.onTool(thatName).
 *   - anything else (thoughts, plans, user chunks...): ignored.
 * - .onRequest(acp.methods.client.session.requestPermission, ({ params }) => ({ outcome:
 *   decidePermission(toolNameFromMeta(params.toolCall._meta) ??
 *   names.get(params.toolCall.toolCallId), params.options) })). The title is never used.
 */
export function connectClient(child: ChildProcess, events: Pick<StartOptions, "onText" | "onTool">): acp.ClientConnection {
  const names = new Map<string, string>();
  const reported = new Set<string>();

  const app = acp
    .client()
    .onNotification(acp.methods.client.session.update, ({ params }) => {
      const update = params.update;
      if (update.sessionUpdate === "agent_message_chunk") {
        const content = update.content;
        if (content !== null && typeof content === "object" && "type" in content) {
          if ((content as Record<string, unknown>).type === "text") {
            const text = (content as Record<string, unknown>).text;
            if (typeof text === "string") {
              events.onText(text);
            }
          }
        }
      } else if (
        update.sessionUpdate === "tool_call" ||
        update.sessionUpdate === "tool_call_update"
      ) {
        const name = toolNameFromMeta(update._meta);
        if (typeof name === "string") {
          names.set(update.toolCallId, name);
          const thatName = ourToolName(name);
          if (thatName !== undefined && !reported.has(update.toolCallId)) {
            reported.add(update.toolCallId);
            events.onTool(thatName);
          }
        }
      }
    })
    .onRequest(acp.methods.client.session.requestPermission, ({ params }) => ({
      outcome: decidePermission(
        toolNameFromMeta(params.toolCall._meta) ?? names.get(params.toolCall.toolCallId),
        params.options,
      ),
    }));

  return app.connect(
    acp.ndJsonStream(
      Writable.toWeb(child.stdin!),
      Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>,
    ),
  );
}
// FACTORY:END connect-client

// FACTORY:BEGIN open-session
/**
 * Sets up the one session and resolves to its id. In order, with connection.agent.request:
 * - acp.methods.agent.initialize, { protocolVersion: acp.PROTOCOL_VERSION,
 *   clientCapabilities: {} } (no file system, no terminal);
 * - acp.methods.agent.session.new, { cwd: agentDir, mcpServers: [{ name: SERVER_NAME,
 *   command: process.execPath, args: [MCP_MAIN], env: [{ name: "FINAPP_DATA_DIR", value:
 *   dataDir }] }], _meta: sessionMeta(await readFile(join(agentDir, "AGENTS.md"), "utf8")) };
 * - acp.methods.agent.session.setMode, { sessionId, modeId: "default" } — the adapter would
 *   otherwise start in the user's own default mode.
 * Rejects if any step does.
 */
async function openSession(connection: acp.ClientConnection, agentDir: string, dataDir: string): Promise<string> {
  await connection.agent.request(acp.methods.agent.initialize, {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: {},
  });
  const { sessionId } = await connection.agent.request(acp.methods.agent.session.new, {
    cwd: agentDir,
    mcpServers: [
      {
        name: SERVER_NAME,
        command: process.execPath,
        args: [MCP_MAIN],
        env: [{ name: "FINAPP_DATA_DIR", value: dataDir }],
      },
    ],
    _meta: sessionMeta(await readFile(join(agentDir, "AGENTS.md"), "utf8")),
  });
  await connection.agent.request(acp.methods.agent.session.setMode, {
    sessionId,
    modeId: "default",
  });
  return sessionId;
}
// FACTORY:END open-session

// FACTORY:BEGIN start-claude
/**
 * Starts the adapter and one session, and resolves to the AgentProcess.
 * Startup: child = spawnAdapter(options.env, options.agentDir); connection =
 * connectClient(child, options); sessionId = await withDeadline(Promise.race([openSession(
 * connection, options.agentDir, options.dataDir), exited]), STARTUP_TIMEOUT_MS), where `exited`
 * is a promise that rejects when the child emits "exit" or "error" (give it a .catch so it is
 * never unhandled). On any failure (also a synchronous throw of spawnAdapter or connectClient):
 * await killGroup(child) if there is a child, and reject with toChatError(error).
 * After startup, if the child exits and close() has not been called: call options.onExit() once
 * and void killGroup(child) to end what it left behind. If the child has already exited by the
 * time startup finishes, treat it as a startup failure.
 * The AgentProcess:
 * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:
 *   "text", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection
 *   becomes toChatError(error). (The request also rejects when the child dies.)
 * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures
 *   are ignored.
 * - close(): the first call marks it closed and keeps the promise of killGroup(child); every call
 *   returns that promise. Never rejects.
 */
export async function startClaude(options: StartOptions): Promise<AgentProcess> {
  let child: ChildProcess | undefined;
  let closed = false;
  let closePromise: Promise<void> | undefined;
  let exitedResolved = false;
  let onExitCalled = false;

  try {
    child = spawnAdapter(options.env, options.agentDir);

    const exited = new Promise<never>((_resolve, reject) => {
      const handler = () => {
        exitedResolved = true;
        reject(new Error("child exited"));
      };
      child!.on("exit", handler);
      child!.on("error", handler);
    });
    exited.catch(() => {});

    const connection = connectClient(child, options);

    const sessionId = await withDeadline(
      Promise.race([openSession(connection, options.agentDir, options.dataDir), exited]),
      STARTUP_TIMEOUT_MS,
    );

    if (exitedResolved) {
      await killGroup(child!);
      throw toChatError(new Error("child exited during startup"));
    }

    const agentProcess: AgentProcess = {
      prompt: async (text: string) => {
        try {
          const result = await connection.agent.request(acp.methods.agent.session.prompt, {
            sessionId,
            prompt: [{ type: "text", text: guardInput(text) }],
          });
          return result.stopReason;
        } catch (error) {
          throw toChatError(error);
        }
      },
      cancel: async () => {
        try {
          await connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });
        } catch {
          // failures are ignored
        }
      },
      close: () => {
        if (closed) return closePromise!;
        closed = true;
        closePromise = killGroup(child!);
        return closePromise;
      },
    };

    const onExitHandler = () => {
      if (closed) return;
      if (onExitCalled) return;
      onExitCalled = true;
      options.onExit();
      void killGroup(child!);
    };

    child.on("exit", onExitHandler);
    child.on("error", onExitHandler);

    return agentProcess;
  } catch (error) {
    if (child) {
      await killGroup(child);
    }
    throw toChatError(error);
  }
}
// FACTORY:END start-claude
