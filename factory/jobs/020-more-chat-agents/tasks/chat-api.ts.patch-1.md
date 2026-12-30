target: packages/server/src/chat-api.ts
markers: apply-chat-request

## Failing functions (current code)
```ts
// FACTORY:BEGIN apply-chat-request
/**
 * Answers one chat route whose method and token have been checked. A 200 body is
 * JSON.stringify of the ChatState.
 * - "/api/chat": chat.state() (`text` is ignored).
 * - a POST path: JSON.parse(text) fails: 400 "Invalid input". Then
 *   "/api/chat/send": chatSendInput.safeParse; failure: 400 "Invalid input: <first issue's path
 *   joined with '.'>", or "Invalid input" if that path is empty; never include a value, an
 *   unknown key or the zod message. Success: chat.send(data.text).
 *   "/api/chat/stop" and "/api/chat/new": chatEmptyInput.safeParse, failure as above; success:
 *   chat.stop(), or await chat.reset().
 *   "/api/chat/agent": chatAgentInput.safeParse; ANY failure (bad value, missing or extra key, not
 *   an object) is 400 "Invalid input: agent", never echoing anything; success:
 *   chat.select(data.agent).
 * - a ChatError thrown by the chat: its status, and its message as the body.
 * - any other path: 404 "Not found". Other errors are not caught.
 */
export async function applyChatRequest(chat: Chat, path: string, text: string): Promise<ChatReply> {
  if (path === "/api/chat") {
    return { status: 200, body: JSON.stringify(chat.state()) };
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { status: 400, body: "Invalid input" };
  }

  if (path === "/api/chat/send") {
    const result = chatSendInput.safeParse(data);
    if (!result.success) {
      const issue = result.error.issues[0];
      const msg = issue.path.length === 0 ? "Invalid input" : `Invalid input: ${issue.path.join(".")}`;
      return { status: 400, body: msg };
    }
    try {
      return { status: 200, body: JSON.stringify(chat.send(result.data.text)) };
    } catch (error) {
      if (error instanceof ChatError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/chat/stop") {
    const result = chatEmptyInput.safeParse(data);
    if (!result.success) {
      const issue = result.error.issues[0];
      const msg = issue.path.length === 0 ? "Invalid input" : `Invalid input: ${issue.path.join(".")}`;
      return { status: 400, body: msg };
    }
    try {
      return { status: 200, body: JSON.stringify(chat.stop()) };
    } catch (error) {
      if (error instanceof ChatError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/chat/new") {
    const result = chatEmptyInput.safeParse(data);
    if (!result.success) {
      const issue = result.error.issues[0];
      const msg = issue.path.length === 0 ? "Invalid input" : `Invalid input: ${issue.path.join(".")}`;
      return { status: 400, body: msg };
    }
    try {
      return { status: 200, body: JSON.stringify(await chat.reset()) };
    } catch (error) {
      if (error instanceof ChatError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/chat/agent") {
    const result = chatAgentInput.safeParse(data);
    if (!result.success) {
      return { status: 400, body: "Invalid input: agent" };
    }
    try {
      return { status: 200, body: JSON.stringify(chat.select(result.data.agent)) };
    } catch (error) {
      if (error instanceof ChatError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-chat-request
```

## Diagnosis and fixes
- apply-chat-request: tsc TS18048: `result.error.issues[0]` may be undefined. 1. Use `const issue = result.error.issues[0];` then `const path = issue?.path.join(".") ?? ""` (name it `where`, as `path` is a parameter) and `where ? `Invalid input: ${where}` : "Invalid input"`. 2. Avoid the three copies: one local arrow `const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChatReply => ...` inside this function.

## Context
Do not read any file; everything needed is here. All names used in the code are already imported.
type ChatReply = { status: 200 | 400 | 404 | 409; body: string };

## Tests
packages/server/src/agent-process.test.ts, chat-http.test.ts

## Constraints
Keep the signatures and doc comments. Change only what is listed.
