target: packages/server/src/agent-process.ts
markers: agent-env, our-tool-name, connect-client

## Failing functions (current code)
```ts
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
    const private = profile.privateEnv(privateDir);
    for (const [name, value] of Object.entries(private)) {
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
    return name;
  }
  return undefined;
}
// FACTORY:END our-tool-name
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
    if (update.sessionUpdate === "agent_message_chunk" && update.content?.type === "text") {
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

  app.connect(acp.ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>));

  return app;
}
// FACTORY:END connect-client
```

## Diagnosis and fixes
- agent-env: tsc TS1214: `private` is a reserved word. 1. Rename that variable to `privateVars`.
- our-tool-name: tsc TS2322: `name` is a string. 1. Return `name as AgentToolName`.
- connect-client: tsc TS2739: the function returns the ClientApp, but must return the connection. 1. `const app = acp.client();` stays, register both handlers, then `return app.connect(acp.ndJsonStream(...));`.

## Context
Do not read any file; everything needed is here. All names used in the code are already imported.
AgentToolName is a string union type.

## Tests
packages/server/src/agent-process.test.ts, chat-http.test.ts

## Constraints
Keep the signatures and doc comments. Change only what is listed.
