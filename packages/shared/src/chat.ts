// The dashboard chat's data, as the server sends it. No imports of code: the dashboard uses it.
import type { AgentToolName } from "./agent-tools.ts";

export type ChatMessage = { role: "user" | "agent"; text: string } | { role: "tool"; name: AgentToolName };
export type ChatState = { status: "idle" | "working"; messages: ChatMessage[]; error: string | null };

/** The longest message the user can send. */
export const MAX_CHAT_TEXT = 4000;
