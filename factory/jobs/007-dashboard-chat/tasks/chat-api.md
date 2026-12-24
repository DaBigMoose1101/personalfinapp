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
  throw new Error("not implemented");
}
// FACTORY:END apply-chat

```

## Context
chatSendInput, chatEmptyInput: packages/shared/src/agent-inputs.ts. Chat, ChatError: packages/server/src/chat.ts. A similar function: applyChange in packages/server/src/change-api.ts.

## Tests
packages/server/src/chat-http.test.ts.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess.
