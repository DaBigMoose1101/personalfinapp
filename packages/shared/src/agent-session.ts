// The file the running app leaves in the data directory so the MCP server can find it.
import { z } from "zod";

export const AGENT_SESSION_NAME = "agent-session.json";

export const agentSessionSchema = z.strictObject({
  port: z.int().min(1).max(65535),
  /** The agent token of this launch. It opens only /api/agent/. */
  token: z.string().regex(/^[0-9a-f]{64}$/),
});
export type AgentSession = z.infer<typeof agentSessionSchema>;
