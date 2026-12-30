// The dashboard chat's data, as the server sends it. No imports of code: the dashboard uses it.
import type { AgentToolName } from "./agent-tools.ts";

export type ChatMessage = { role: "user" | "agent"; text: string } | { role: "tool"; name: AgentToolName };
/** The agents the chat can use. */
export type ChatAgentId = "claude" | "gemini";

/** In the order the picker lists them. `provider` is who receives the user's messages and data. */
export const CHAT_AGENTS: readonly { id: ChatAgentId; label: string; provider: string }[] = [
  { id: "claude", label: "Claude", provider: "Anthropic" },
  { id: "gemini", label: "Gemini", provider: "Google" },
];

export type ChatState = { agent: ChatAgentId; status: "idle" | "working"; messages: ChatMessage[]; error: string | null };

/** The longest message the user can send. */
export const MAX_CHAT_TEXT = 4000;
