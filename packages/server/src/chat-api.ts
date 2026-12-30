// The chat routes' work, apart from HTTP.
import { chatAgentInput, chatEmptyInput, chatSendInput } from "@finapp/shared/agent-inputs";
import { ChatError, type Chat } from "./chat.ts";

export type ChatReply = { status: 200 | 400 | 404 | 409; body: string };

/** The chat routes and the one method each accepts (GET includes HEAD). */
export const CHAT_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  ["/api/chat", "GET"],
  ["/api/chat/send", "POST"],
  ["/api/chat/stop", "POST"],
  ["/api/chat/new", "POST"],
  ["/api/chat/agent", "POST"],
]);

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
  throw new Error("not implemented");
}
// FACTORY:END apply-chat-request
