target: packages/server/src/agent-process.ts
markers: open-session

## Functions
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END open-session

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
