// Spec 016, AC9: the export_data tool, called by an SDK client against a running app server.
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "../../server/src/server.ts";
import { ACCOUNTS_FILE, writeDataFile } from "../../server/src/storage.ts";
import { createMcpServer, NOTICE } from "./server.ts";

const AGENT = "b2".repeat(32);

let base: string;
let dir: string;
let app: RunningServer;
let client: Client;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-mcp-export-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "SecretBankName", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  app = await startServer({ port: 0, webRoot: base, api: { token: "0f".repeat(32), agentToken: AGENT, dir } });
  await writeFile(join(base, "agent-session.json"), JSON.stringify({ port: app.port, token: AGENT }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await createMcpServer(base).connect(serverSide);
  await client.connect(clientSide);
});

afterEach(async () => {
  await client?.close();
  await app?.close();
  await rm(base, { recursive: true, force: true });
});

type Result = { content: { text: string }[]; isError?: boolean };

describe("export_data", () => {
  it("is one of exactly twenty-five tools, hinted as saving", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(25);
    expect(tools.map((t) => t.name).sort()).toEqual([...AGENT_TOOL_NAMES].sort());
    const tool = tools.find((t) => t.name === "export_data")!;
    expect(tool.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, idempotentHint: true });
    for (const part of ["computer", "no filters", "replaces", "only", "when the user asks", '"Export"', "read tools"]) {
      expect(tool.description).toContain(part);
    }
    expect(tool.inputSchema.required).toEqual(["dataSet"]);
    expect(Object.keys(tool.inputSchema.properties ?? {}).sort()).toEqual(["dataSet", "format"]);
  });

  it("has the app write the file and replies without data or paths", async () => {
    const result = (await client.callTool({ name: "export_data", arguments: { dataSet: "accounts" } })) as Result;
    expect(result.isError).toBeFalsy();
    const text = result.content[0]!.text;
    expect(JSON.parse(text.slice(NOTICE.length + 1))).toEqual({ dataSet: "accounts", format: "csv", file: "exports/accounts.csv", rows: 1 });
    expect(text).not.toContain(base);
    expect(text).not.toContain("SecretBankName");
    expect(await readdir(join(dir, "exports"))).toEqual(["accounts.csv"]);
  });

  it("refuses a path as a data set", async () => {
    const result = (await client.callTool({ name: "export_data", arguments: { dataSet: "../x" } })) as Result;
    expect(result.isError).toBe(true);
    expect(await readdir(dir)).not.toContain("exports");
  });
});
