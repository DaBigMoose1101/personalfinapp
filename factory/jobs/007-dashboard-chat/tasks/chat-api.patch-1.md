target: packages/server/src/chat-api.ts
markers: apply-chat

## Functions
```ts
// FACTORY:BEGIN apply-chat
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

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChatReply => {
    const issue = error?.issues[0];
    const pathStr = issue?.path ? issue.path.join(".") : "";
    return { status: 400, body: pathStr ? `Invalid input: ${pathStr}` : "Invalid input" };
  };

  if (path === "/api/chat/send") {
    const result = chatSendInput.safeParse(data);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(chat.send(data.text)) };
  }
  if (path === "/api/chat/stop") {
    const result = chatEmptyInput.safeParse(data);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(chat.stop()) };
  }
  if (path === "/api/chat/new") {
    const result = chatEmptyInput.safeParse(data);
    if (!result.success) return invalid(result.error);
    return { status: 200, body: JSON.stringify(await chat.reset()) };
  }

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-chat
```

## Output
```
chat-api.ts(50,58): error TS18046: 'data' is of type 'unknown'.
x passes the trimmed text to send: expected send to be called with 'hi' (got the untrimmed '  hi  ')
x answers 409 with the chat's message: expected 500 to be 409
```

## Diagnosis and fixes
1. In the send branch call `chat.send(result.data.text)`, not `data.text`: the parsed data is typed and trimmed.
2. A ChatError thrown by chat.send/stop/reset is not caught. Wrap the three POST branches in try/catch: if the error is `instanceof ChatError`, return { status: error.status, body: error.message }; rethrow anything else. (`await` inside the try for reset.) ChatError is already imported.

## Context
ChatError: packages/server/src/chat.ts (has `status: 400 | 409`).

## Tests
packages/server/src/chat-http.test.ts

## Constraints
Keep all other behaviour. No new functions at module level, no new imports, no `any` or casts.
