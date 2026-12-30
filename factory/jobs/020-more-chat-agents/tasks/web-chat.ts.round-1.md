target: packages/web/src/chat.ts
markers: use-chat-send

## Failing function (current code)
```ts
  // FACTORY:BEGIN use-chat-send
  /**
   * Sends a message for `agent`, the one the screen names: POST "/api/chat/send" with
   * { text, agent }. Resolves true if that reply was "ok", else false (no token or signal, another
   * send in flight, or aborted). The reply is applied as described on useChat.
   */
  async function send(text: string, agent: ChatAgentId): Promise<boolean> {
    if (!token) return false;
    if (sendInFlightRef.current) return false;

    sendInFlightRef.current = true;

    try {
      const signal = abortControllerRef.current?.signal;
      if (!signal) {
        sendInFlightRef.current = false;
        return false;
      }

      const requestNumber = ++requestNumberRef.current;
      clearTimer();
      const result = await requestChat(token, "/api/chat/send", { text }, signal);

      if (signal.aborted) {
        sendInFlightRef.current = false;
        return false;
      }

      applyResult(result, requestNumber);
      sendInFlightRef.current = false;

      return result.status === "ok";
    } catch {
      sendInFlightRef.current = false;
      return false;
    }
  }
  // FACTORY:END use-chat-send
```

## Diagnosis and fixes
The body does not send the agent. 1. The POST body must be `{ text, agent }`.

## Context
Do not read any file; everything needed is here. All names used are already imported.


## Tests
/home/porter/personalfinapp/.worktrees/020-more-chat-agents/packages/web/src/chat.test.tsx

## Constraints
Keep the signature and doc comment. Change only what is listed. No new top-level functions.
