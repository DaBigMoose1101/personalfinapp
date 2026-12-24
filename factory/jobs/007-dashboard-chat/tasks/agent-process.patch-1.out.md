# patch agent-process.patch-1

target: packages/server/src/agent-process.ts
markers: start-claude

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief and understand what needs to be fixed:

1. The `exited` promise needs to be created as `new Promise<never>(...)` without chaining `.catch()` on it. Instead, call `exited.catch(() => {});` on a separate line.

2. The `cancel` method needs to return `Promise<void>` - it should be `async` and `await` the notify inside try/catch.

3. Rename the local `process` object to `agentProcess` to avoid shadowing the Node global.

Let me write the corrected function.

### Tool write_function

```
{"marker":"start-claude","code":"// FACTORY:BEGIN start-claude\n/**\n * Starts the adapter and one session, and resolves to the AgentProcess.\n * Startup: child = spawnAdapter(options.env, options.agentDir); connection =\n * connectClient(child, options); sessionId = await withDeadline(Promise.race([openSession(\n * connection, options.agentDir, options.dataDir), exited]), STARTUP_TIMEOUT_MS), where `exited`\n * is a promise that rejects when the child emits \"exit\" or \"error\" (give it a .catch so it is\n * never unhandled). On any failure (also a synchronous throw of spawnAdapter or connectClient):\n * await killGroup(child) if there is a child, and reject with toChatError(error).\n * After startup, if the child exits and close() has not been called: call options.onExit() once\n * and void killGroup(child) to end what it left behind. If the child has already exited by the\n * time startup finishes, treat it as a startup failure.\n * The AgentProcess:\n * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:\n *   \"text\", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection\n *   becomes toChatError(error). (The request also rejects when the child dies.)\n * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures\n *   are ignored.\n * - close(): the first call marks it closed and keeps the promise of killGroup(child); every call\n *   returns that promise. Never rejects.\n */\nexport async function startClaude(options: StartOptions): Promise<AgentProcess> {\n  let child: ChildProcess | undefined;\n  let closed = false;\n  let closePromise: Promise<void> | undefined;\n  let exitedResolved = false;\n  let onExitCalled = false;\n\n  try {\n    child = spawnAdapter(options.env, options.agentDir);\n\n    const exited = new Promise<never>((_resolve, reject) => {\n      const handler = () => {\n        exitedResolved = true;\n        reject(new Error(\"child exited\"));\n      };\n      child!.on(\"exit\", handler);\n      child!.on(\"error\", handler);\n    });\n    exited.catch(() => {});\n\n    const connection = connectClient(child, options);\n\n    const sessionId = await withDeadline(\n      Promise.race([openSession(connection, options.agentDir, options.dataDir), exited]),\n      STARTUP_TIMEOUT_MS,\n    );\n\n    if (exitedResolved) {\n      await killGroup(child!);\n      throw toChatError(new Error(\"child exited during startup\"));\n    }\n\n    const agentProcess: AgentProcess = {\n      prompt: async (text: string) => {\n        try {\n          const result = await connection.agent.request(acp.methods.agent.session.prompt, {\n            sessionId,\n            prompt: [{ type: \"text\", text: guardInput(text) }],\n          });\n          return result.stopReason;\n        } catch (error) {\n          throw toChatError(error);\n        }\n      },\n      cancel: async () => {\n        try {\n          await connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });\n        } catch {\n          // failures are ignored\n        }\n      },\n      close: () => {\n        if (closed) return closePromise!;\n        closed = true;\n        closePromise = killGroup(child!);\n        return closePromise;\n      },\n    };\n\n    const onExitHandler = () => {\n      if (closed) return;\n      if (onExitCalled) return;\n      onExitCalled = true;\n      options.onExit();\n      void killGroup(child!);\n    };\n\n    child.on(\"exit\", onExitHandler);\n    child.on(\"error\", onExitHandler);\n\n    return agentProcess;\n  } catch (error) {\n    if (child) {\n      await killGroup(child);\n    }\n    throw toChatError(error);\n  }\n}\n// FACTORY:END start-claude"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"start-claude","code":"/**\n * Starts the adapter and one session, and resolves to the AgentProcess.\n * Startup: child = spawnAdapter(options.env, options.agentDir); connection =\n * connectClient(child, options); sessionId = await withDeadline(Promise.race([openSession(\n * connection, options.agentDir, options.dataDir), exited]), STARTUP_TIMEOUT_MS), where `exited`\n * is a promise that rejects when the child emits \"exit\" or \"error\" (give it a .catch so it is\n * never unhandled). On any failure (also a synchronous throw of spawnAdapter or connectClient):\n * await killGroup(child) if there is a child, and reject with toChatError(error).\n * After startup, if the child exits and close() has not been called: call options.onExit() once\n * and void killGroup(child) to end what it left behind. If the child has already exited by the\n * time startup finishes, treat it as a startup failure.\n * The AgentProcess:\n * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:\n *   \"text\", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection\n *   becomes toChatError(error). (The request also rejects when the child dies.)\n * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures\n *   are ignored.\n * - close(): the first call marks it closed and keeps the promise of killGroup(child); every call\n *   returns that promise. Never rejects.\n */\nexport async function startClaude(options: StartOptions): Promise<AgentProcess> {\n  let child: ChildProcess | undefined;\n  let closed = false;\n  let closePromise: Promise<void> | undefined;\n  let exitedResolved = false;\n  let onExitCalled = false;\n\n  try {\n    child = spawnAdapter(options.env, options.agentDir);\n\n    const exited = new Promise<never>((_resolve, reject) => {\n      const handler = () => {\n        exitedResolved = true;\n        reject(new Error(\"child exited\"));\n      };\n      child!.on(\"exit\", handler);\n      child!.on(\"error\", handler);\n    });\n    exited.catch(() => {});\n\n    const connection = connectClient(child, options);\n\n    const sessionId = await withDeadline(\n      Promise.race([openSession(connection, options.agentDir, options.dataDir), exited]),\n      STARTUP_TIMEOUT_MS,\n    );\n\n    if (exitedResolved) {\n      await killGroup(child!);\n      throw toChatError(new Error(\"child exited during startup\"));\n    }\n\n    const agentProcess: AgentProcess = {\n      prompt: async (text: string) => {\n        try {\n          const result = await connection.agent.request(acp.methods.agent.session.prompt, {\n            sessionId,\n            prompt: [{ type: \"text\", text: guardInput(text) }],\n          });\n          return result.stopReason;\n        } catch (error) {\n          throw toChatError(error);\n        }\n      },\n      cancel: async () => {\n        try {\n          await connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });\n        } catch {\n          // failures are ignored\n        }\n      },\n      close: () => {\n        if (closed) return closePromise!;\n        closed = true;\n        closePromise = killGroup(child!);\n        return closePromise;\n      },\n    };\n\n    const onExitHandler = () => {\n      if (closed) return;\n      if (onExitCalled) return;\n      onExitCalled = true;\n      options.onExit();\n      void killGroup(child!);\n    };\n\n    child.on(\"exit\", onExitHandler);\n    child.on(\"error\", onExitHandler);\n\n    return agentProcess;\n  } catch (error) {\n    if (child) {\n      await killGroup(child);\n    }\n    throw toChatError(error);\n  }\n}"}
```

→

```
OK: wrote 98 lines between the start-claude markers; all functions written
```

## Stopped: every marker written
