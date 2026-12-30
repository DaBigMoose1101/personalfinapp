target: packages/server/src/agent-process.ts
markers: start-agent

## Functions
```ts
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
 *   "text", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection
 *   becomes toChatError(error, id). (The request also rejects when the child dies.)
 * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures
 *   are ignored.
 * - close(): marks it closed and returns end(). Never rejects.
 */
export async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {
  throw new Error("not implemented");
}
// FACTORY:END start-agent
```

## Context
Do NOT read agent-process.ts or other files; everything needed is here and already imported.
```ts
// in agent-process.ts
const MCP_MAIN: string; export const STARTUP_TIMEOUT_MS: number;
export type StartOptions = { env: NodeJS.ProcessEnv; dataDir: string; agentDir: string; onText(text: string): void; onTool(name: AgentToolName): void; onExit(): void };
export function guardInput(text: string): string;
export function withDeadline<T>(promise: Promise<T>, ms: number): Promise<T>;
export function toChatError(error: unknown, id?: ChatAgentId): ChatError;
export async function makePrivateFolder(files: PrivateFile[]): Promise<string>;
export async function removePrivateFolder(dir: string | undefined): Promise<void>;
function spawnAgent(id: ChatAgentId, source: NodeJS.ProcessEnv, agentDir: string, privateDir: string | undefined): ChildProcess;
export function killGroup(child: ChildProcess): Promise<void>;
export function connectClient(child: ChildProcess, events: Pick<StartOptions, "onText" | "onTool">, profile?: AgentProfile): acp.ClientConnection;
// connection.agent.request(acp.methods.agent.session.prompt, { sessionId, prompt }) resolves to { stopReason }
export type AgentProcess = { prompt(text: string): Promise<StopReason>; cancel(): Promise<void>; close(): Promise<void> };
// agent-profiles.ts
export const SERVER_NAME: string; export const AGENT_PROFILES: Record<ChatAgentId, AgentProfile>;
// AgentProfile: { keyVariable?: string; files?(instructions): PrivateFile[]; sessionMeta?(instructions): Record<string, unknown>; mode: string; ... }
// chat.ts
class SignInError extends ChatError; function chatMessages(id): { signIn: string; ... }
```

Tests: agent-restrictions.test.ts.

## Constraints
Write from this context only. Never log anything. No new top-level functions.
