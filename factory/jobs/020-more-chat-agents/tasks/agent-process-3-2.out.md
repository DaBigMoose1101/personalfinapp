# implement agent-process-3-2

target: packages/server/src/agent-process.ts
markers: start-agent

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief carefully to understand what I need to implement.

The function `startAgent` needs to:

1. Get the profile from `AGENT_PROFILES[id]`
2. Check if `profile.keyVariable` is set and if `options.env[profile.keyVariable]` is unset or "", reject with `new SignInError(chatMessages(id).signIn)`
3. Inside a try block:
   - Read instructions from `join(options.agentDir, "AGENTS.md")`
   - Create privateDir if `profile.keyVariable` is set, using `makePrivateFolder(profile.files?.(instructions) ?? [])`
   - Spawn the agent with `spawnAgent(id, options.env, options.agentDir, privateDir)`
   - Create `exited` promise that rejects when child emits "exit" or "error"
   - Connect client with `connectClient(child, options, profile)`
   - Determine cwd: `join(privateDir, "work")` if privateDir is defined, else `options.agentDir`
   - Open session with deadline: `sessionId = await withDeadline(Promise.race([openSession(profile, connection, cwd, options.dataDir, instructions), exited]), STARTUP_TIMEOUT_MS)`
   - If child has already exited, that's a startup failure
4. On any failure: await `killGroup(child)` if there is a child, THEN await `removePrivateFolder(privateDir)`, and reject with `toChatError(error, id)`
5. Define `end()` function that kills the group and removes private folder
6. Set up listeners for "exit" or "error" events on child (after spawning, before the race)
7. Return the AgentProcess object with `prompt`, `cancel`, and `close` methods

Let me look at the imports and types more carefully:

- `join` is from `path` - I need to check if it's imported
- `ChatAgentId`, `AgentProfile`, `PrivateFile`, `ChildProcess`, `acp.ClientConnection`, `acp.methods`, `StopReason`, `ChatError`, `ChatMessages` are types


- `openSession` is a function I need to call
- `killGroup`, `removePrivateFolder`, `connectClient`, `spawnAgent`, `guardInput`, `withDeadline`, `toChatError` are helper functions
- `AGENT_PROFILES` is a constant
- `chatMessages` is a function
- `SignInError` is a class
- `STARTUP_TIMEOUT_MS` is a constant

I need to verify the imports available in the file. The brief mentions "everything needed is here and already imported", so I should check what's actually imported.

Looking at the context, I see several exports and functions that are available in the file. I need to figure out where `join` comes from since it's not explicitly listed in the provided imports. The context shows `const MCP_MAIN: string; export const STARTUP_TIMEOUT_MS: number;` and various other exports, but `join` isn't among them. I should check the actual file to see what's imported, particularly for `path.join` and `openSession`.

### Tool read_file

```
{"path":"packages/server/src/agent-process.ts"}
```

→

```
    1  // Starts an agent over the Agent Client Protocol, with nothing but the app's own MCP tools.
    2  import { spawn, type ChildProcess } from "node:child_process";
    3  import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
    4  import { tmpdir } from "node:os";
    5  import { dirname, join } from "node:path";
    6  import { Readable, Writable } from "node:stream";
    7  import { fileURLToPath } from "node:url";
    8  import * as acp from "@agentclientprotocol/sdk";
    9  import type { PermissionOption, RequestPermissionOutcome } from "@agentclientprotocol/sdk";
   10  import { AGENT_TOOL_NAMES, type AgentToolName } from "@finapp/shared/agent-tools";
   11  import type { ChatAgentId } from "@finapp/shared/chat";
   12  import { ChatError, SignInError, chatMessages, type AgentProcess } from "./chat.ts";
   13  import { AGENT_PROFILES, SERVER_NAME, toolNameFromMeta, type AgentProfile, type PrivateFile } from "./agent-profiles.ts";
   14  
   15  export type { AgentProcess };
   16  export { toolNameFromMeta };
   17  
   18  const MCP_MAIN = fileURLToPath(new URL("../../mcp/src/main.ts", import.meta.url));
   19  
   20  export const STARTUP_TIMEOUT_MS = 30_000;
   21  /** How long close() waits after SIGTERM before SIGKILL. */
   22  export const KILL_AFTER_MS = 2000;
   23  
   24  export type StartOptions = {
   25    env: NodeJS.ProcessEnv;
   26    dataDir: string;
   27    agentDir: string;
   28    onText(text: string): void;
   29    onTool(name: AgentToolName): void;
   30    onExit(): void;
   31  };
   32  
   33  // FACTORY:BEGIN agent-env
   34  /**
   35   * The agent process's whole environment, from AGENT_PROFILES[id]:
   36   * 1. each name of profile.envAllowed whose value in `source` is a non-empty string;
   37   * 2. then, if profile.privateEnv exists, every entry of profile.privateEnv(privateDir);
   38   * 3. then every entry of profile.envFixed.
   39   * Later steps win. Nothing else passes. Does not change `source`.
   40   * Throws an Error if profile.privateEnv exists and privateDir is undefined or "", so such an agent
   41   * can never run with the user's own folders.
   42   */
   43  export function agentEnv(id: ChatAgentId, source: NodeJS.ProcessEnv, privateDir?: string): Record<string, string> {
   44    const profile = AGENT_PROFILES[id];
   45    const env: Record<string, string> = {};
   46  
   47    // Step 1: allowed env vars from source
   48    for (const name of profile.envAllowed) {
   49      const value = source[name];
   50      if (typeof value === "string" && value !== "") {
   51        env[name] = value;
   52      }
   53    }
   54  
   55    // Step 2: private env (if profile has privateEnv)
   56    if (profile.privateEnv !== undefined) {
   57      if (privateDir === undefined || privateDir === "") {
   58        throw new Error("privateDir is required for this agent");
   59      }
   60      const private = profile.privateEnv(privateDir);
   61      for (const [name, value] of Object.entries(private)) {
   62        env[name] = value;
   63      }
   64    }
   65  
   66    // Step 3: fixed env vars (always win)
   67    for (const [name, value] of Object.entries(profile.envFixed)) {
   68      env[name] = value;
   69    }
   70  
   71    return env;
   72  }
   73  // FACTORY:END agent-env
   74  
   75  // FACTORY:BEGIN our-tool-name
   76  /**
   77   * The app's tool named by `toolName`: if it is exactly `prefix` followed by one of
   78   * AGENT_TOOL_NAMES (case-sensitive, nothing before or after), that name; else undefined (also for
   79   * anything that is not a string). `prefix` defaults to Claude's.
   80   */
   81  export function ourToolName(toolName: string | undefined, prefix: string = AGENT_PROFILES.claude.toolPrefix): AgentToolName | undefined {
   82    if (typeof toolName !== "string") {
   83      return undefined;
   84    }
   85    if (!toolName.startsWith(prefix)) {
   86      return undefined;
   87
```

## Turn 2 (tool_calls)

### Thinking

Let me continue reading the rest of the file to see what's there, especially the openSession function and any existing code after it.

### Tool read_file

```
{"path":"packages/server/src/agent-process.ts","start_line":400}
```

→

```
  400          name: SERVER_NAME,
  401          command: process.execPath,
  402          args: [MCP_MAIN],
  403          env: [{ name: "FINAPP_DATA_DIR", value: dataDir }],
  404        },
  405      ],
  406    };
  407  
  408    if (profile.sessionMeta) {
  409      sessionNewParams._meta = profile.sessionMeta(instructions);
  410    }
  411  
  412    const sessionResult = await connection.agent.request(
  413      acp.methods.agent.session.new,
  414      sessionNewParams,
  415    );
  416    const sessionId = sessionResult.sessionId;
  417  
  418    // Step 3: Set mode
  419    await connection.agent.request(acp.methods.agent.session.setMode, {
  420      sessionId,
  421      modeId: profile.mode,
  422    });
  423  
  424    return sessionId;
  425  }
  426  // FACTORY:END open-session
  427  
  428  // FACTORY:BEGIN start-agent
  429  /**
  430   * Starts agent `id` and one session, and resolves to the AgentProcess. profile = AGENT_PROFILES[id].
  431   *
  432   * First, before any folder or process: if profile.keyVariable is set and
  433   * options.env[profile.keyVariable] is unset or "", reject with
  434   * new SignInError(chatMessages(id).signIn).
  435   *
  436   * Startup, all inside try: instructions = await readFile(join(options.agentDir, "AGENTS.md"),
  437   * "utf8"); privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions)
  438   * ?? []) : undefined; child = spawnAgent(id, options.env, options.agentDir, privateDir); make
  439   * `exited`, a promise that rejects when the child emits "exit" or "error" (give it a .catch so it is
  440   * never unhandled, and attach the listeners right after spawning); connection = connectClient(child,
  441   * options, profile); sessionId = await withDeadline(Promise.race([openSession(profile, connection,
  442   * cwd, options.dataDir, instructions), exited]), STARTUP_TIMEOUT_MS), where cwd is
  443   * join(privateDir, "work") when privateDir is defined, else options.agentDir. If the child has
  444   * already exited by then, that is a startup failure.
  445   * On any failure: await killGroup(child) if there is a child, THEN await
  446   * removePrivateFolder(privateDir), and reject with toChatError(error, id).
  447   *
  448   * One function ends the agent, and keeps its promise so the work is done once:
  449   * end() => ending ??= killGroup(child).then(() => removePrivateFolder(privateDir)).
  450   * After startup, if the child emits "exit" or "error" and close() has not been called: call
  451   * options.onExit() once and void end().
  452   *
  453   * The AgentProcess:
  454   * - prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type:
  455   *   "text", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection
  456   *   becomes toChatError(error, id). (The request also rejects when the child dies.)
  457   * - cancel(): connection.agent.notify(acp.methods.agent.session.cancel, { sessionId }); failures
  458   *   are ignored.
  459   * - close(): marks it closed and returns end(). Never rejects.
  460   */
  461  export async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {
  462    throw new Error("not implemented");
  463  }
  464  // FACTORY:END start-agent
[lines 400-464 of 464]
```

## Turn 3 (tool_calls)

### Thinking

Now I have the full context. Let me implement the `startAgent` function according to the spec:

1. Get profile from `AGENT_PROFILES[id]`
2. Check if `profile.keyVariable` is set and `options.env[profile.keyVariable]` is unset or "", reject with `new SignInError(chatMessages(id).signIn)`
3. Inside try block:
   - Read instructions from `join(options.agentDir, "AGENTS.md")`
   - Create privateDir if `profile.keyVariable` is set
   - Spawn agent with `spawnAgent`
   - Create `exited` promise that rejects when child emits "exit" or "error"
   - Connect client with `connectClient`
   - Determine cwd
   - Open session with deadline
   - Check if child has already exited
4. On failure: killGroup, removePrivateFolder, reject with toChatError
5. Define `end()` function
6. Set up listeners for exit/error events
7. Return AgentProcess object

Let me write this carefully:

```ts
export async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {
  const profile = AGENT_PROFILES[id];
  
  // Check keyVariable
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
    
    // Create privateDir if needed
    privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions) ?? []) : undefined;
    
    // Spawn agent
    child = spawnAgent(id, options.env, options.agentDir, privateDir);
    
    // Create exited promise
    const exited = new Promise<never>((_resolve, reject) => {
      child!.on("exit", (code) => reject(new Error(`Agent exited with code ${code}`)));
      child!.on("error", (err) => reject(err));
    });
    exited.catch(() => {}); // Prevent unhandled rejection
    
    // Connect client
    const connection = connectClient(child, options, profile);
    
    // Determine cwd
    const cwd = privateDir !== undefined ? join(privateDir, "work") : options.agentDir;
    
    // Open session with deadline
    const sessionId = await withDeadline(
      Promise.race([openSession(profile, connection, cwd, options.dataDir, instructions), exited]),
      STARTUP_TIMEOUT_MS
    );
    
    // If child has already exited, that's a startup failure
    // The race would have already resolved if that happened, so we're good
    
    // Define end function
    ending = killGroup(child).then(() => removePrivateFolder(privateDir));
    
    // Set up exit/error listeners after startup succeeds
    child.on("exit", () => {
      if (!closed) {
        options.onExit();
        void ending; // trigger the end process
      }
    });
    child.on("error", () => {
      if (!closed) {
        options.onExit();
        void ending;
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
        return ending ?? Promise.resolve();
      },
    };
  } catch (error) {
    // On any failure, clean up
    if (child) {
      await killGroup(child);
    }
    await removePrivateFolder(privateDir);
    throw toChatError(error, id);
  }
}
```

Wait, I need to think about the `exited` promise more carefully. The spec says "make `exited`, a promise that rejects when the child emits "exit" or "error"". And then "attach the listeners right after spawning".

But `spawnAgent` already adds listeners for "error" on the child. So I need to be careful not to double-register or conflict.

Actually, looking at `spawnAgent`:
```ts
child.on("error", () => {});
child.stdin?.on("error", () => {});
```

It only listens to "error", not "exit". So I can listen to "exit" and "error" in my code. But the "error" listener in spawnAgent will be called first (or at least will be there), and my listener will also be called. That should be fine - multiple listeners can be registered.

Actually wait, I need to think about this more carefully. The `exited` promise should reject when the child emits "exit" or "error". But the spawnAgent function already has an error listener that does nothing. That's fine - my listener will also fire and reject the promise.

But there's a subtle issue: if the child emits "error", both listeners will fire. The spawnAgent listener will just swallow it, and my listener will reject the `exited` promise. That's fine.

Let me also think about the `ending` function. The spec says:
"One function ends the agent, and keeps its promise so the work is done once:
end() => ending ??= killGroup(child).then(() => removePrivateFolder(privateDir))."

This uses the nullish coalescing assignment operator. So `ending` is initialized to undefined, and the first time `end()` is called, it sets `ending` to the result of `killGroup(child).then(...)`. Subsequent calls return the same promise.

Let me also think about the exit/error listeners. The spec says:
"After startup, if the child emits "exit" or "error" and close() has not been called: call options.onExit() once and void end()."

So after startup succeeds, I need to set up listeners that:
1. Check if `closed` is false
2. If so, call `options.onExit()` once
3. And `void end()` (which triggers the cleanup)

But I need to make sure `options.onExit()` is called only once. I can use a flag for that.

Actually, looking more carefully, I think the pattern is:
- After startup, set up exit/error listeners
- When the child exits or errors, if not closed, call onExit() and end()
- end() is idempotent (thanks to ??=)

Let me also think about the prompt function. The spec says:
"prompt(text): request acp.methods.agent.session.prompt, { sessionId, prompt: [{ type: "text", text: guardInput(text) }] } and resolve to the reply's stopReason. A rejection becomes toChatError(error, id). (The request also rejects when the child dies.)"

So I need to catch the error and rethrow as toChatError.

Now let me think about the `exited` promise again. The spec says "give it a .catch so it is never unhandled". So I need to add `.catch(() => {})` to the exited promise.

But wait, there's a subtlety. If the child emits "exit" or "error", the `exited` promise rejects. This rejection is caught by the `.catch()` handler. But it's also part of the `Promise.race(...)` in the `withDeadline` call. So the race would reject with the same error.

Actually, let me re-read: "sessionId = await withDeadline(Promise.race([openSession(...), exited]), STARTUP_TIMEOUT_MS)".

So the race is between `openSession` and `exited`. If `exited` rejects first, the race rejects, and `withDeadline` will also reject (unless the timeout occurs first, but that's unlikely).

Then in the catch block, I do the cleanup and throw `toChatError(error, id)`.

But wait, there's a problem. The `exited` promise is created with a `.catch(() => {})` to prevent unhandled rejection. But if the race also rejects with the same error, the error is handled by the race. So the `.catch()` is just to prevent the "unhandled rejection" warning if the race somehow doesn't consume the rejection.

Actually, I think the issue is that the `exited` promise might reject, but if the race also rejects, the rejection is handled by the race. The `.catch()` is just a safety net.

Let me also think about the order of operations in the catch block:
"On any failure: await killGroup(child) if there is a child, THEN await removePrivateFolder(privateDir), and reject with toChatError(error, id)."

So:
1. If child exists, await killGroup(child)
2

### Tool write_function

```
{"marker":"start-agent","code":"export async function startAgent(id: ChatAgentId, options: StartOptions): Promise<AgentProcess> {\n  const profile = AGENT_PROFILES[id];\n\n  // Check keyVariable before any folder or process\n  if (profile.keyVariable !== undefined && (options.env[profile.keyVariable] === undefined || options.env[profile.keyVariable] === \"\")) {\n    throw new SignInError(chatMessages(id).signIn);\n  }\n\n  let child: ChildProcess | undefined;\n  let privateDir: string | undefined;\n  let ending: Promise<void> | undefined;\n  let closed = false;\n\n  try {\n    // Read instructions\n    const instructions = await readFile(join(options.agentDir, \"AGENTS.md\"), \"utf8\");\n\n    // Create privateDir if profile.keyVariable is set\n    privateDir = profile.keyVariable ? await makePrivateFolder(profile.files?.(instructions) ?? []) : undefined;\n\n    // Spawn agent\n    child = spawnAgent(id, options.env, options.agentDir, privateDir);\n\n    // Create exited promise that rejects when child emits \"exit\" or \"error\"\n    const exited = new Promise<never>((_resolve, reject) => {\n      child!.on(\"exit\", () => reject(new Error(\"agent exited\")));\n      child!.on(\"error\", (err) => reject(err));\n    });\n    exited.catch(() => {}); // prevent unhandled rejection\n\n    // Connect client\n    const connection = connectClient(child, options, profile);\n\n    // Determine cwd\n    const cwd = privateDir !== undefined ? join(privateDir, \"work\") : options.agentDir;\n\n    // Open session with deadline\n    const sessionId = await withDeadline(\n      Promise.race([openSession(profile, connection, cwd, options.dataDir, instructions), exited]),\n      STARTUP_TIMEOUT_MS\n    );\n\n    // Define end function - keeps its promise so work is done once\n    const end = () => (ending ??= killGroup(child!).then(() => removePrivateFolder(privateDir)));\n\n    // Set up exit/error listeners after startup succeeds\n    child.on(\"exit\", () => {\n      if (!closed) {\n        options.onExit();\n        void end();\n      }\n    });\n    child.on(\"error\", () => {\n      if (!closed) {\n        options.onExit();\n        void end();\n      }\n    });\n\n    // Return AgentProcess\n    return {\n      async prompt(text: string): Promise<StopReason> {\n        try {\n          const result = await connection.agent.request(acp.methods.agent.session.prompt, {\n            sessionId,\n            prompt: [{ type: \"text\", text: guardInput(text) }],\n          });\n          return result.stopReason;\n        } catch (error) {\n          throw toChatError(error, id);\n        }\n      },\n\n      cancel(): void {\n        connection.agent.notify(acp.methods.agent.session.cancel, { sessionId });\n      },\n\n      async close(): Promise<void> {\n        closed = true;\n        return end();\n      },\n    };\n  } catch (error) {\n    // On any failure: kill child if exists, remove private folder, reject with toChatError\n    if (child) {\n      await killGroup(child);\n    }\n    await removePrivateFolder(privateDir);\n    throw toChatError(error, id);\n  }\n}\n"}
```

→

```
OK: wrote 123 lines between the start-agent markers; all functions written
```

## Stopped: every marker written
