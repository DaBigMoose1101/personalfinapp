target: packages/server/src/agent-process.ts
markers: make-private-folder, remove-private-folder, spawn-agent, connect-client

## Functions
```ts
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
  throw new Error("not implemented");
}
// FACTORY:END make-private-folder

// FACTORY:BEGIN remove-private-folder
/**
 * Deletes a private folder and all in it: rm(dir, { recursive: true, force: true, maxRetries: 3 }).
 * Does nothing if dir is undefined. Never rejects: a failed deletion is ignored.
 */
export async function removePrivateFolder(dir: string | undefined): Promise<void> {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END spawn-agent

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
  throw new Error("not implemented");
}
// FACTORY:END connect-client
```

## Context
AgentProfile, PrivateFile: packages/server/src/agent-profiles.ts. agentEnv, ourToolName, decidePermission, StartOptions, guardInput are in this file. mkdtemp, chmod, mkdir, writeFile, rm (node:fs/promises), tmpdir, join, dirname, spawn are imported.

## Tests
packages/server/src/agent-process.test.ts: "the private folder", "connectClient", "permissions for Gemini".

## Constraints
Call os.tmpdir() inside the function, not at module load.
Imports are already in place; add none. Define no new functions or constants outside the markers. Never log anything.
