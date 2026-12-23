// A failure that is not an AppError must not reach the agent in detail.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { expect, it, vi } from "vitest";
import { createMcpServer } from "./server.ts";

vi.mock("./app-client.ts", () => ({
  AppError: class AppError extends Error {},
  fetchReport: async () => {
    throw new Error("secret /home/someone token");
  },
}));

it("answers 'Something went wrong.'", async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await createMcpServer("/nowhere").connect(serverSide);
  await client.connect(clientSide);
  expect(await client.callTool({ name: "get_accounts" })).toEqual({
    content: [{ type: "text", text: "Something went wrong." }],
    isError: true,
  });
  await client.close();
});
