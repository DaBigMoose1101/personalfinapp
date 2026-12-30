// Starts an agent over the Agent Client Protocol, with nothing but the app's own MCP tools.
import { spawn, type ChildProcess } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import * as acp from "@agentclientprotocol/sdk";
import type { PermissionOption, RequestPermissionOutcome, StopReason } from "@agentclientprotocol/sdk";
import { AGENT_TOOL_NAMES, type AgentToolName } from "@finapp/shared/agent-tools";
import type { ChatAgentId } from "@finapp/shared/chat";
import { ChatError, SignInError, chatMessages, type AgentProcess } from "./chat.ts";
import { AGENT_PROFILES, SERVER_NAME, toolNameFromMeta, type AgentProfile, type PrivateFile } from "./agent-profiles.ts";

export type { AgentProcess };
export { toolNameFromMeta };

const MCP_MAIN = fileURLToPath(new URL("../../mcp/src/main.ts", import.meta.url));

export const STARTUP_TIMEOUT_MS = 30_000;
/** How long close() waits after SIGTERM before SIGKILL. */
export const KILL_AFTER_MS = 2000;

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
 * The agent process's whole environment, from AGENT_PROFILES[id]:
 * 1. each name of profile.envAllowed whose value in `source` is a non-empty string;
 * 2. then, if profile.privateEnv exists, every entry of profile.privateEnv(privateDir);
 * 3. then every entry of profile.envFixed.
 * Later steps win. Nothing else passes. Does not change `source`.
 * Throws an Error if profile.privateEnv exists and privateDir is undefined or "", so such an agent
 * can never run with the user's own folders.
 */
export function agentEnv(id: ChatAgentId, source: NodeJS.ProcessEnv, privateDir?: string): Record<string, string> {
  const profile = AGENT_PROFILES[id];
  const env: Record<string, string> = {};

  // Step 1: allowed env vars from source
  for (const name of profile.envAllowed) {
    const value = source[name];
    if (typeof value === "string" && value !== "") {
      env[name] = value;
    }
  }

  // Step 2: private env (if profile has privateEnv)
  if (profile.privateEnv !== undefined) {
    if (privateDir === undefined || privateDir === "") {
      throw new Error("privateDir is required for this agent");
    }
    const privateVars = profile.privateEnv(privateDir);
    for (const [name, value] of Object.entries(privateVars)) {
      env[name] = value;
    }
  }

  // Step 3: fixed env vars (always win)
  for (const [name, value] of Object.entries(profile.envFixed)) {
    env[name] = value;
  }

  return env;
}
// FACTORY:END agent-env

// FACTORY:BEGIN our-tool-name
/**
 * The app's tool named by `toolName`: if it is exactly `prefix` followed by one of
 * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined (also for
 * anything that is not a string). `prefix` defaults to Claude's.
 */
export function ourToolName(toolName: string | undefined, prefix: string = AGENT_PROFILES.claude.toolPrefix): AgentToolName | undefined {
  if (typeof toolName !== "string") {
    return undefined;
  }
  if (!toolName.startsWith(prefix)) {
    return undefined;
  }
  const name = toolName.slice(prefix.length);
  if (AGENT_TOOL_NAMES.includes(name as AgentToolName)) {
    return name as AgentToolName;
  }
  return undefined;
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
  const wantedKind = !profile.preApproved && ourToolName(toolName, profile.toolPrefix) !== undefined
    ? "allow_once"
    : "reject_once";

  for (const option of options) {
    if (option.kind === wantedKind) {
      return { outcome: "selected", optionId: option.optionId };
    }
  }

  return { outcome: "cancelled" };
}
// FACTORY:END decide-permission

// FACTORY:BEGIN guard-input
/**
 * The user's text as it is safe to give an agent, which otherwise acts on some of it itself:
 * 1. A program may attach a file for "@<path>". So a space is inserted after every "@" that is not
 *    directly preceded by an ASCII letter or digit (judged on the original text):
 *    text.replace(/(?<![A-Za-z0-9])@/g, "@ "). "a@b.com" stays; "@x" becomes "@ x",
 *    "@@x" becomes "@ @ x", '@"x"' becomes '@ "x"'.
 * 2. A program runs some messages as commands, even after leading whitespace: `commandPrefixes`
 *    (the profile's) says how they start. So if the result of 1, after trimStart(), starts with one
 *    of them, return "Message: " + result.
 */
export function guardInput(text: string, commandPrefixes: readonly string[]): string {
  let result = text.replace(/(?<![A-Za-z0-9])@/g, "@ ");
  if (commandPrefixes.some(prefix => result.trimStart().startsWith(prefix))) {
    result = "Message: " + result;
  }
  return result;
}
// FACTORY:END guard-input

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

// FACTORY:BEGIN to-chat-error
/**
 * The error startAgent or prompt() rejects with, for agent `id` (default "claude"), given any thrown
 * value: if AGENT_PROFILES[id].isSignInError(error), new SignInError(chatMessages(id).signIn); else
 * new ChatError(chatMessages(id).notStarted). Nothing of the original error (message, data, cause)
 * is kept. Never throws.
 */
export function toChatError(error: unknown, id: ChatAgentId = "claude"): ChatError {
  try {
    if (AGENT_PROFILES[id].isSignInError(error)) {
      return new SignInError(chatMessages(id).signIn);
    }
    return new ChatError(chatMessages(id).notStarted);
  } catch {
    return new ChatError(chatMessages(id).notStarted);
  }
}
// FACTORY:END to-chat-error

// FACTORY:BEGIN make-private-folder
/**
 * Makes an agent's private folder and resolves to its path:
 * - dir = await mkdtemp(join(tmpdir(), "finapp-agent-")), then chmod(dir, 0o700);
 * - mkdir "home", "tmp" and "work" in it, mode 0o700;
 * - for each file of `files`: mkdir(dirname(join(dir, file.path)), { recursive: true, mode: 0o700 }),
 *   then writeFile(join(dir, file.path), file.content, { mode: 0o600 }).
 * If anything after mkdtemp fails, removes dir (await removePrivateFolder(dir)) and rethrows.
 */
export async function makePrivateFolder(files: PrivateFile[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "finapp-agent-"));
  try {
    await chmod(dir, 0o700);
    await mkdir(join(dir, "home"), { mode: 0o700 });
    await mkdir(join(dir, "tmp"), { mode: 0o700 });
    await mkdir(join(dir, "work"), { mode: 0o700 });
    for (const file of files) {
      const fullPath = join(dir, file.path);
      await mkdir(dirname(fullPath), { recursive: true, mode: 0o700 });
      await writeFile(fullPath, file.content, { mode: 0o600 });
    }
    return dir;
  } catch (err) {
    await removePrivateFolder(dir);
    throw err;
  }
}
// FACTORY:END make-private-folder

// FACTORY:BEGIN remove-private-folder
/**
 * Deletes a private folder and all in it: rm(dir, { recursive: true, force: true, maxRetries: 3 }).
 * Does nothing if dir is undefined. Never rejects: a failed deletion is ignored.
 */
export async function removePrivateFolder(dir: string | undefined): Promise<void> {
  if (dir === undefined) return;
  try {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // ignore
  }
}
// FACTORY:END remove-private-folder

// FACTORY:BEGIN spawn-agent
/**
 * Starts the agent's installed program as a child process, never through npx, PATH or a shell:
 * spawn(process.execPath, [profile.bin(), ...profile.args(privateDir ?? "")], { cwd, env:
 * agentEnv(id, source, privateDir), detached: true, stdio: ["pipe", "pipe", "ignore"] }), where
 * profile = AGENT_PROFILES[id] and cwd is join(privateDir, "work") when privateDir is defined, else
 * agentDir. Adds listeners that ignore "error" on the child and on child.stdin, so a failed spawn or
 * a closed pipe never crashes the app.
 */
function spawnAgent(id: ChatAgentId, source: NodeJS.ProcessEnv, agentDir: string, privateDir: string | undefined): ChildProcess {
  const profile = AGENT_PROFILES[id];
  const cwd = privateDir !== undefined ? join(privateDir, "work") : agentDir;
  const child = spawn(process.execPath, [profile.bin(), ...profile.args(privateDir ?? "")], {
    cwd,
    env: agentEnv(id, source, privateDir),
    detached: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  child.on("error", () => {});
  child.stdin?.on("error", () => {});
  return child;
}
// FACTORY:END spawn-agent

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

// FACTORY:BEGIN connect-client
/**
 * The ACP connection to the child:
 * app.connect(acp.ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!) as
 * ReadableStream<Uint8Array>)), where app = acp.client() with exactly these two handlers (none
 * for files or terminals, so those get "method not found"):
 * - .onNotification(acp.methods.client.session.update, ({ params }) => ...), on params.update:
 *   - sessionUpdate "agent_message_chunk" with content.type "text": events.onText(content.text);
 *   - sessionUpdate "tool_call" or "tool_call_update": name = profile.toolName(update).
 *     If name is a string, remember it in a Map by update.toolCallId. If
 *     ourToolName(name, profile.toolPrefix) is defined and this id has not been reported before
 *     (a Set), events.onTool(thatName).
 *   - anything else (thoughts, plans, user chunks...): ignored.
 * - .onRequest(acp.methods.client.session.requestPermission, ({ params }) => ({ outcome:
 *   decidePermission(profile.toolName(params.toolCall) ?? names.get(params.toolCall.toolCallId),
 *   params.options, profile) })). The title is never used.
 * `profile` defaults to Claude's.
 */
export function connectClient(
  child: ChildProcess,
  events: Pick<StartOptions, "onText" | "onTool">,
  profile: AgentProfile = AGENT_PROFILES.claude,
): acp.ClientConnection {
  const names = new Map<string, string>();
  const reported = new Set<string>();
  const app = acp.client();

  app.onNotification(acp.methods.client.session.update, ({ params }) => {
    const update = params.update as { sessionUpdate?: string; content?: { type?: string; text?: string }; toolCallId?: string; _meta?: unknown; title?: string };
    if (update.sessionUpdate === "agent_message_chunk" && update.content?.type === "text" && typeof update.content.text === "string") {
      events.onText(update.content.text);
    } else if (update.sessionUpdate === "tool_call" || update.sessionUpdate === "tool_call_update") {
      const name = profile.toolName(update as { toolCallId: string; _meta?: unknown });
      if (typeof name === "string" && update.toolCallId !== undefined) {
        names.set(update.toolCallId, name);
        const thatName = ourToolName(name, profile.toolPrefix);
        if (thatName !== undefined && !reported.has(update.toolCallId)) {
          reported.add(update.toolCallId);
          events.onTool(thatName);
        }
      }
    }
  });

  app.onRequest(acp.methods.client.session.requestPermission, ({ params }) => ({
    outcome: decidePermission(
      profile.toolName(params.toolCall as { toolCallId: string; _meta?: unknown }) ?? names.get((params.toolCall as { toolCallId: string }).toolCallId),
      params.options,
      profile,
    ),
  }));

  return app.connect(acp.ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>));
}
// FACTORY:END connect-client

// FACTORY:BEGIN open-session
/**
 * Sets up the one session and resolves to its id. In order, with connection.agent.request:
 * - acp.methods.agent.initialize, { protocolVersion: acp.PROTOCOL_VERSION,
 *   clientCapabilities: {} } (no file system, no terminal);
 * - acp.methods.agent.session.new, { cwd, mcpServers: [{ name: SERVER_NAME, command:
 *   process.execPath, args: [MCP_MAIN], env: [{ name: "FINAPP_DATA_DIR", value: dataDir }] }] }, plus
 *   _meta: profile.sessionMeta(instructions) only if profile.sessionMeta exists;
 * - acp.methods.agent.session.setMode, { sessionId, modeId: profile.mode }.
 * Rejects if any step does.
 */
async function openSession(
  profile: AgentProfile,
  connection: acp.ClientConnection,
  cwd: string,
  dataDir: string,
  instructions: string,
): Promise<string> {
  // Step 1: Initialize
  await connection.agent.request(acp.methods.agent.initialize, {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: {},
  });

  // Step 2: Create session
  const { sessionId } = await connection.agent.request(
    acp.methods.agent.session.new,
    {
      cwd,
      mcpServers: [
        {
          name: SERVER_NAME,
          command: process.execPath,
          args: [MCP_MAIN],
          env: [{ name: "FINAPP_DATA_DIR", value: dataDir }],
        },
      ],
      ...(profile.sessionMeta ? { _meta: profile.sessionMeta(instructions) } : {}),
    },
  );

  // Step 3: Set mode
  await connection.agent.request(acp.methods.agent.session.setMode, {
    sessionId,
    modeId: profile.mode,
  });

  return sessionId;
}
// FACTORY:END open-session

// FACTORY:BEGIN start-agent
/**
 * Starts agent `id` and one session, and resolves to the AgentProcess. profile = AGENT_PROFILES[id].
 *
 * First, before any folder or process: if profile.keyVariable is set and
 * options.env[profile.keyVariable] is unset or "", reject with
 * new SignInError(chatMessages(id).signIn).
 *
 * Startup, all inside try: instructions = await readFile(join(options.agentDir, "AGENTS.md"),
 * "utf8"); privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions)
 * ?? []) : undefined; child = spawnAgent(id, options.env, options.agentDir, privateDir); make
 * `exited`, a promise that rejects when the child emits "exit" or "error" (give it a .catch so it is
 * never unhandled, and attach the listeners right after spawning); connection = connectClient(child,
 * options, profile); sessionId = await withDeadline(Promise.race([openSession(profile, connection,
 * cwd, options.dataDir, instructions), exited]), STARTUP_TIMEOUT_MS), where cwd is
 * join(privateDir, "work") when privateDir is defined, else options.agentDir. If the child has
 * already exited by then, that is a startup failure.
 * On any failure: await killGroup(child) if there is a child, THEN await
 * removePrivateFolder(privateDir), and reject with toChatError(error, id).
 *
 * One function ends the agent, and keeps its promise so the work is done once:
 * end() => ending ??= killGroup(child).then(() => removePrivateFolder(privateDir)).
 * After startup, if the child emits "exit" or "error" and close() has not been called: call
 * options.onExit() once and void end().
 *
 * The AgentProcess:
 * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:
 *   "text", text: guardInput(text, profile.commandPrefixes) }] } and resolve to the reply's stopReason. A rejection
 *   becomes toChatError(error, id). (The request also rejects when the child dies.)
 * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures
 *   are ignored.
 * - close(): marks it closed and returns end(). Never rejects.
 */
export async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {
  const profile = AGENT_PROFILES[id];

  // Check keyVariable before any folder or process
  if (profile.keyVariable !== undefined && (options.env[profile.keyVariable] === undefined || options.env[profile.keyVariable] === "")) {
    throw new SignInError(chatMessages(id).signIn);
  }

  let child: ChildProcess | undefined;
  let privateDir: string | undefined;
  let ending: Promise<void> | undefined;
  let closed = false;

  try {
    // Read instructions
    const instructions = await readFile(join(options.agentDir, "AGENTS.md"), "utf8");

    // Create privateDir if profile.keyVariable is set
    privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions) ?? []) : undefined;

    // Spawn agent
    child = spawnAgent(id, options.env, options.agentDir, privateDir);

    // Create exited promise that rejects when child emits "exit" or "error"
    const exited = new Promise<never>((_resolve, reject) => {
      child!.on("exit", () => reject(new Error("agent exited")));
      child!.on("error", (err) => reject(err));
    });
    exited.catch(() => {}); // prevent unhandled rejection

    // Connect client
    const connection = connectClient(child, options, profile);

    // Determine cwd
    const cwd = privateDir !== undefined ? join(privateDir, "work") : options.agentDir;

    // Open session with deadline
    const sessionId = await withDeadline(
      Promise.race([openSession(profile, connection, cwd, options.dataDir, instructions), exited]),
      STARTUP_TIMEOUT_MS
    );

    // If the child has already exited by then, that is a startup failure
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error("agent exited");
    }

    // Define end function - keeps its promise so work is done once
    const end = () => (ending ??= killGroup(child!).then(() => removePrivateFolder(privateDir)));

    // Set up one handler for exit/error that calls onExit at most once
    let told = false;
    const handleExit = () => {
      if (!closed && !told) {
        told = true;
        options.onExit();
        void end();
      }
    };
    child.on("exit", handleExit);
    child.on("error", handleExit);

    // Return AgentProcess
    return {
      async prompt(text: string): Promise<StopReason> {
        try {
          const result = await connection.agent.request(acp.methods.agent.session.prompt, {
            sessionId,
            prompt: [{ type: "text", text: guardInput(text, profile.commandPrefixes) }],
          });
          return result.stopReason;
        } catch (error) {
          throw toChatError(error, id);
        }
      },

      async cancel(): Promise<void> {
        try {
          await connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });
        } catch {
          // failures are ignored
        }
      },

      async close(): Promise<void> {
        closed = true;
        return end();
      },
    };
  } catch (error) {
    // On any failure: kill child if exists, remove private folder, reject with toChatError
    if (child) {
      await killGroup(child);
    }
    await removePrivateFolder(privateDir);
    throw toChatError(error, id);
  }
}
// FACTORY:END start-agent
