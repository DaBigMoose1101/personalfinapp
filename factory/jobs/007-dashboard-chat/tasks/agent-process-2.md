target: packages/server/src/agent-process.ts
markers: spawn-adapter, kill-group, connect-client, open-session, start-claude

## Functions
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END spawn-adapter


// FACTORY:BEGIN kill-group
/**
 * Ends the child and everything it started (it leads its own process group). Never rejects.
 * If child.pid is undefined (the spawn failed), resolves at once. Otherwise:
 * process.kill(-pid, "SIGTERM"), then check every 50 ms with process.kill(-pid, 0) until it
 * throws (the group is gone) — then resolve. If the group is still there after KILL_AFTER_MS,
 * process.kill(-pid, "SIGKILL") and resolve once it is gone (or after one more second).
 * Every process.kill is in try/catch.
 */
function killGroup(child: ChildProcess): Promise<void> {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END start-claude

```

## Context
Constants, imports, sessionMeta and the other helpers: packages/server/src/agent-process.ts (whole file).
ACP client library (@agentclientprotocol/sdk):
- `const app = acp.client().onNotification(method, handler).onRequest(method, handler); const connection: acp.ClientConnection = app.connect(stream);`
- handlers receive `({ params })`. params of session update: { sessionId, update } where update.sessionUpdate is a discriminant; chunk updates have `content` ({type:"text",text} or other types); tool_call / tool_call_update have `toolCallId` and `_meta`.
- params of requestPermission: { sessionId, toolCall: { toolCallId, _meta?, title? }, options: PermissionOption[] }; the handler returns { outcome: RequestPermissionOutcome }.
- `await connection.agent.request(acp.methods.agent.session.new, {...})` returns { sessionId }; prompt returns { stopReason }; `connection.agent.notify(method, params)` returns a promise.

## Tests
packages/server/src/agent-process.test.ts: describe 'connectClient'. packages/server/src/agent-restrictions.test.ts: all tests (they run the real adapter; spawnAdapter, killGroup, openSession and startClaude are tested there).

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess. The environment of the child is only agentEnv(env). Never log, never print. Do not use a shell.
