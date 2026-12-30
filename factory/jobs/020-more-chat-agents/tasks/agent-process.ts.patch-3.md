target: packages/server/src/agent-process.ts
markers: connect-client

## Failing function (current code)
```ts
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

  return app.connect(acp.ndJsonStream(Writable.toWeb(child.stdin!), Readable.toWeb(child.stdout!) as ReadableStream<Uint8Array>));
}
// FACTORY:END connect-client
```

## Diagnosis and fixes
tsc TS2345: `update.content.text` may be undefined. 1. Add `&& typeof update.content.text === "string"` to the first condition.

## Context
Do not read any file.

## Tests
packages/server/src/agent-process.test.ts

## Constraints
Change nothing else.
