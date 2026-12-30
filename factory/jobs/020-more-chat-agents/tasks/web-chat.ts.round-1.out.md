# patch web-chat.ts.round-1

target: packages/web/src/chat.ts
markers: use-chat-send

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `send` function in `packages/web/src/chat.ts`.
The diagnosis says: "The body does not send the agent. 1. The POST body must be `{ text, agent }`."

Looking at the current code:
```ts
      const result = await requestChat(token, "/api/chat/send", { text }, signal);
```
It should be:
```ts
      const result = await requestChat(token, "/api/chat/send", { text, agent }, signal);
```

I will update the function accordingly.

Let's verify the exact code to write:
```ts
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
      const result = await requestChat(token, "/api/chat/send", { text, agent }, signal);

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
```

I'll call `write_function` with marker `use-chat-send` and this code.
Check constraints: Keep signature and doc comment. Change only what's listed.
The doc comment and signature match the original.
I will produce the function exactly.
Done. 
Proceeding. 
Calling write_function. 
Wait, let's make sure the formatting matches exactly what's expected, including indentation.
The original has 2 spaces indentation inside the class/method context. I'll keep it as is.
Ready. 
Output matches request.

### Tool write_function

```
{"marker":"use-chat-send","code":"  async function send(text: string, agent: ChatAgentId): Promise<boolean> {\n    if (!token) return false;\n    if (sendInFlightRef.current) return false;\n\n    sendInFlightRef.current = true;\n\n    try {\n      const signal = abortControllerRef.current?.signal;\n      if (!signal) {\n        sendInFlightRef.current = false;\n        return false;\n      }\n\n      const requestNumber = ++requestNumberRef.current;\n      clearTimer();\n      const result = await requestChat(token, \"/api/chat/send\", { text, agent }, signal);\n\n      if (signal.aborted) {\n        sendInFlightRef.current = false;\n        return false;\n      }\n\n      applyResult(result, requestNumber);\n      sendInFlightRef.current = false;\n\n      return result.status === \"ok\";\n    } catch {\n      sendInFlightRef.current = false;\n      return false;\n    }\n  }"}
```

→

```
OK: wrote 36 lines between the use-chat-send markers; all functions written
```

## Stopped: every marker written
