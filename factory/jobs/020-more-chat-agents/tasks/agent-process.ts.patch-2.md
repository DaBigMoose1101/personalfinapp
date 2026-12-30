target: packages/server/src/agent-process.ts
markers: open-session, start-agent

## Failing functions (current code)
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
  // Step 1: Initialize
  await connection.agent.request(acp.methods.agent.initialize, {
    protocolVersion: acp.PROTOCOL_VERSION,
    clientCapabilities: {},
  });

  // Step 2: Create session
  const sessionNewParams: {
    cwd: string;
    mcpServers: Array<{
      name: string;
      command: string;
      args: string[];
      env: Array<{ name: string; value: string }>;
    }>;
    _meta?: Record<string, unknown>;
  } = {
    cwd,
    mcpServers: [
      {
        name: SERVER_NAME,
        command: process.execPath,
        args: [MCP_MAIN],
        env: [{ name: "FINAPP_DATA_DIR", value: dataDir }],
      },
    ],
  };

  if (profile.sessionMeta) {
    sessionNewParams._meta = profile.sessionMeta(instructions);
  }

  const sessionResult = await connection.agent.request(
    acp.methods.agent.session.new,
    sessionNewParams,
  );
  const sessionId = sessionResult.sessionId;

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
 *   "text", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection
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

    // Define end function - keeps its promise so work is done once
    const end = () => (ending ??= killGroup(child!).then(() => removePrivateFolder(privateDir)));

    // Set up exit/error listeners after startup succeeds
    child.on("exit", () => {
      if (!closed) {
        options.onExit();
        void end();
      }
    });
    child.on("error", () => {
      if (!closed) {
        options.onExit();
        void end();
      }
    });

    // Return AgentProcess
    return {
      async prompt(text: string): Promise<StopReason> {
        try {
          const result = await connection.agent.request(acp.methods.agent.session.prompt, {
            sessionId,
            prompt: [{ type: "text", text: guardInput(text) }],
          });
          return result.stopReason;
        } catch (error) {
          throw toChatError(error, id);
        }
      },

      cancel(): void {
        connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });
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
```

## Diagnosis and fixes
- open-session: tsc TS18046: sessionResult is unknown (the params variable defeats the overload). 1. Pass the object literal directly: `const { sessionId } = await connection.agent.request(acp.methods.agent.session.new, { cwd, mcpServers: [ ... ], ...(profile.sessionMeta ? { _meta: profile.sessionMeta(instructions) } : {}) });`.
- start-agent: Problems: (a) cancel() must be `async cancel(): Promise<void>` and ignore failures: try { await connection.agent.notify(...) } catch {}. (b) A child that already exited by the end of startup must be a startup failure: right after the await of withDeadline, `if (child.exitCode !== null || child.signalCode !== null) throw new Error("agent exited");`. (c) onExit must be called at most once even if both "exit" and "error" fire: use one handler function with a `told` boolean, attached with child.on for both.

## Context
Do not read any file; everything needed is here. All names used in the code are already imported.


## Tests
packages/server/src/agent-process.test.ts, chat-http.test.ts

## Constraints
Keep the signatures and doc comments. Change only what is listed.
