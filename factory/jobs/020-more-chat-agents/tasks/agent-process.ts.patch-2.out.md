# patch agent-process.ts.patch-2

target: packages/server/src/agent-process.ts
markers: open-session, start-agent

## Turn 1 (tool_calls)

### Thinking

Let me analyze the failing functions and the diagnosis:

1. **open-session**: The issue is that `sessionResult` is `unknown` because the params variable defeats the overload. The fix is to pass the object literal directly with a conditional spread for `_meta`.

2. **start-agent**: Three issues:
   (a) `cancel()` must be `async cancel(): Promise<void>` and ignore failures
   (b) A child that already exited by the end of startup must be a startup failure - need to check `child.exitCode !== null || child.signalCode !== null` after the `withDeadline`
   (c) `onExit` must be called at most once even if both "exit" and "error" fire - use one handler function with a `told` boolean

Let me write the corrected functions:

For `open-session`:
- Pass the object literal directly to the request, using conditional spread for `_meta`

For `start-agent`:
- Change `cancel()` to `async cancel(): Promise<void>` with try/catch
- Add check after `withDeadline` for child exit code/signal code
- Use one handler function with a `told` boolean for exit/error listeners

Let me write these out:

### Tool write_function

```
{"marker":"open-session","code":"/**\n * Sets up the one session and resolves to its id. In order, with connection.agent.request:\n * - acp.methods.agent.initialize, { protocolVersion: acp.PROTOCOL_VERSION,\n *   clientCapabilities: {} } (no file system, no terminal);\n * - acp.methods.agent.session.new, { cwd, mcpServers: [{ name: SERVER_NAME, command:\n *   process.execPath, args: [MCP_MAIN], env: [{ name: \"FINAPP_DATA_DIR\", value: dataDir }] }] }, plus\n *   _meta: profile.sessionMeta(instructions) only if profile.sessionMeta exists;\n * - acp.methods.agent.session.setMode, { sessionId, modeId: profile.mode }.\n * Rejects if any step does.\n */\nasync function openSession(\n  profile: AgentProfile,\n  connection: acp.ClientConnection,\n  cwd: string,\n  dataDir: string,\n  instructions: string,\n): Promise<string> {\n  // Step 1: Initialize\n  await connection.agent.request(acp.methods.agent.initialize, {\n    protocolVersion: acp.PROTOCOL_VERSION,\n    clientCapabilities: {},\n  });\n\n  // Step 2: Create session\n  const { sessionId } = await connection.agent.request(\n    acp.methods.agent.session.new,\n    {\n      cwd,\n      mcpServers: [\n        {\n          name: SERVER_NAME,\n          command: process.execPath,\n          args: [MCP_MAIN],\n          env: [{ name: \"FINAPP_DATA_DIR\", value: dataDir }],\n        },\n      ],\n      ...(profile.sessionMeta ? { _meta: profile.sessionMeta(instructions) } : {}),\n    },\n  );\n\n  // Step 3: Set mode\n  await connection.agent.request(acp.methods.agent.session.setMode, {\n    sessionId,\n    modeId: profile.mode,\n  });\n\n  return sessionId;\n}"}
```

→

```
OK: wrote 48 lines between the open-session markers; still to write: start-agent
```

### Tool write_function

```
{"marker":"start-agent","code":"/**\n * Starts agent `id` and one session, and resolves to the AgentProcess. profile = AGENT_PROFILES[id].\n *\n * First, before any folder or process: if profile.keyVariable is set and\n * options.env[profile.keyVariable] is unset or \"\", reject with\n * new SignInError(chatMessages(id).signIn).\n *\n * Startup, all inside try: instructions = await readFile(join(options.agentDir, \"AGENTS.md\"),\n * \"utf8\"); privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions)\n * ?? []) : undefined; child = spawnAgent(id, options.env, options.agentDir, privateDir); make\n * `exited`, a promise that rejects when the child emits \"exit\" or \"error\" (give it a .catch so it is\n * never unhandled, and attach the listeners right after spawning); connection = connectClient(child,\n * options, profile); sessionId = await withDeadline(Promise.race([openSession(profile, connection,\n * cwd, options.dataDir, instructions), exited]), STARTUP_TIMEOUT_MS), where cwd is\n * join(privateDir, \"work\") when privateDir is defined, else options.agentDir. If the child has\n * already exited by then, that is a startup failure.\n * On any failure: await killGroup(child) if there is a child, THEN await\n * removePrivateFolder(privateDir), and reject with toChatError(error, id).\n *\n * One function ends the agent, and keeps its promise so the work is done once:\n * end() => ending ??= killGroup(child).then(() => removePrivateFolder(privateDir)).\n * After startup, if the child emits \"exit\" or \"error\" and close() has not been called: call\n * options.onExit() once and void end().\n *\n * The AgentProcess:\n * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:\n *   \"text\", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection\n *   becomes toChatError(error, id). (The request also rejects when the child dies.)\n * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures\n *   are ignored.\n * - close(): marks it closed and returns end(). Never rejects.\n */\nexport async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {\n  const profile = AGENT_PROFILES[id];\n\n  // Check keyVariable before any folder or process\n  if (profile.keyVariable !== undefined && (options.env[profile.keyVariable] === undefined || options.env[profile.keyVariable] === \"\")) {\n    throw new SignInError(chatMessages(id).signIn);\n  }\n\n  let child: ChildProcess | undefined;\n  let privateDir: string | undefined;\n  let ending: Promise<void> | undefined;\n  let closed = false;\n\n  try {\n    // Read instructions\n    const instructions = await readFile(join(options.agentDir, \"AGENTS.md\"), \"utf8\");\n\n    // Create privateDir if profile.keyVariable is set\n    privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions) ?? []) : undefined;\n\n    // Spawn agent\n    child = spawnAgent(id, options.env, options.agentDir, privateDir);\n\n    // Create exited promise that rejects when child emits \"exit\" or \"error\"\n    const exited = new Promise<never>((_resolve, reject) => {\n      child!.on(\"exit\", () => reject(new Error(\"agent exited\")));\n      child!.on(\"error\", (err) => reject(err));\n    });\n    exited.catch(() => {}); // prevent unhandled rejection\n\n    // Connect client\n    const connection = connectClient(child, options, profile);\n\n    // Determine cwd\n    const cwd = privateDir !== undefined ? join(privateDir, \"work\") : options.agentDir;\n\n    // Open session with deadline\n    const sessionId = await withDeadline(\n      Promise.race([openSession(profile, connection, cwd, options.dataDir, instructions), exited]),\n      STARTUP_TIMEOUT_MS\n    );\n\n    // If the child has already exited by then, that is a startup failure\n    if (child.exitCode !== null || child.signalCode !== null) {\n      throw new Error(\"agent exite
```

→

```
OK: wrote 130 lines between the start-agent markers; all functions written
```

## Stopped: every marker written
