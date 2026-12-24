target: packages/server/src/agent-process.ts
markers: start-claude

## Functions
```ts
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

    const exited = new Promise<void>((_resolve, reject) => {
      const handler = () => {
        exitedResolved = true;
        reject(new Error("child exited"));
      };
      child!.on("exit", handler);
      child!.on("error", handler);
    }).catch(() => {});

    const connection = connectClient(child, options);

    const sessionId = await withDeadline(
      Promise.race([openSession(connection, options.agentDir, options.dataDir), exited]),
      STARTUP_TIMEOUT_MS,
    );

    if (exitedResolved) {
      await killGroup(child!);
      throw toChatError(new Error("child exited during startup"));
    }

    const process: AgentProcess = {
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
      cancel: () => {
        connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }).catch(() => {});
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

    return process;
  } catch (error) {
    if (child) {
      await killGroup(child);
    }
    throw toChatError(error);
  }
}
// FACTORY:END start-claude
```

## Type check output
```
agent-process.ts: error TS18046: 'result' is of type 'unknown'.   (result.stopReason in prompt)
agent-process.ts: error TS2322: Type '() => void' is not assignable to type '() => Promise<void>'.   (cancel)
```

## Diagnosis and fixes
1. `exited` ends in `.catch(() => {})`, so it resolves to undefined and sessionId has type `string | void`, which breaks the typed request. Create `exited` as `new Promise<never>(...)` WITHOUT chaining on it, and call `exited.catch(() => {});` on a separate line so it is never unhandled.
2. AgentProcess.cancel must return a Promise<void>: make it `async` and await the notify inside try/catch.
3. Rename the local `process` object to `agentProcess` (it shadows the Node global).

## Context
AgentProcess: packages/server/src/chat.ts (`prompt`, `cancel(): Promise<void>`, `close(): Promise<void>`).

## Tests
packages/server/src/agent-restrictions.test.ts

## Constraints
Keep all other behaviour. No new functions at module level, no new imports.
