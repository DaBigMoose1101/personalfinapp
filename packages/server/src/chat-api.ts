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
 *   unknown key or the zod message. Success: chat.send(data.text, data.agent).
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

  const invalid = (error: { issues: { path: PropertyKey[] }[] }): ChatReply => {
    const issue = error.issues[0];
    const where = issue?.path.join(".") ?? "";
    return { status: 400, body: where ? `Invalid input: ${where}` : "Invalid input" };
  };

  if (path === "/api/chat/send") {
    const result = chatSendInput.safeParse(data);
    if (!result.success) {
      return invalid(result.error);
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
      return invalid(result.error);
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
      return invalid(result.error);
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
