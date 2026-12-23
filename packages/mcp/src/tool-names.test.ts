// AC12: the names the app allows are exactly the MCP server's tools.
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createMcpServer } from "./server.ts";

describe("tool names", () => {
  it("lists exactly AGENT_TOOL_NAMES", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await createMcpServer("/nonexistent").connect(serverSide);
    const client = new Client({ name: "test", version: "0" });
    await client.connect(clientSide);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([...AGENT_TOOL_NAMES].sort());
    for (const tool of tools) expect(tool._meta, tool.name).toEqual({ "anthropic/maxResultSizeChars": 500_000 });
    await client.close();
  });
});
