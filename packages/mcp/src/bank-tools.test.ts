// Spec 018, AC8 and AC7: the two bank tools, called by an SDK client against a running app server.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBanks, type Banks } from "../../server/src/banks.ts";
import { fakeClient } from "../../server/src/fake-plaid.ts";
import { PLAID_ITEMS_FILE } from "../../server/src/plaid-files.ts";
import { startServer, type RunningServer } from "../../server/src/server.ts";
import { writeDataFile } from "../../server/src/storage.ts";
import { createMcpServer, NOTICE } from "./server.ts";

const AGENT = "b2".repeat(32);

let base: string;
let apps: RunningServer[] = [];
let banks: Banks;
let plaid: ReturnType<typeof fakeClient>;
let client: Client;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-mcp-banks-"));
  await writeFile(join(base, "index.html"), "x");
  await writeDataFile(join(base, "config"), PLAID_ITEMS_FILE, [
    { itemId: "item-1", accessToken: "access-MARK-1", institutionId: "ins_1", institution: "Platypus" },
    { itemId: "item-2", accessToken: "access-MARK-2", institutionId: "ins_2", institution: "Gingham" },
  ]);
  plaid = fakeClient();
  plaid.needsSignIn.mockImplementation(async (token) => token === "access-MARK-1");
  banks = await createBanks({
    client: plaid,
    setup: null,
    dir: join(base, "sandbox"),
    configDir: join(base, "config"),
    wait: (_ms, signal) => new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve())),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await createMcpServer(base).connect(serverSide);
  await client.connect(clientSide);
});

afterEach(async () => {
  await client?.close();
  await banks?.close();
  for (const app of apps.splice(0)) await app.close();
  await rm(base, { recursive: true, force: true });
});

async function serve(sandbox: boolean) {
  const app = await startServer({ port: 0, webRoot: base, api: { token: "0f".repeat(32), agentToken: AGENT, dir: join(base, "sandbox"), banks: sandbox ? banks : undefined } });
  apps.push(app);
  await writeFile(join(base, "agent-session.json"), JSON.stringify({ port: app.port, token: AGENT }));
}

type Result = { content: { text: string }[]; isError?: boolean };
const run = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as Result;
const read = (result: Result) => {
  expect(result.isError).toBeFalsy();
  return JSON.parse(result.content[0]!.text.slice(NOTICE.length + 1));
};
const failed = (result: Result, message: string) => {
  expect(result.isError).toBe(true);
  expect(result.content[0]!.text).toBe(message);
};

describe("the bank tools", () => {
  it("are two of twenty-two, with the right hints and descriptions", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(22);
    const get = tools.find((t) => t.name === "get_bank_connections")!;
    const ask = tools.find((t) => t.name === "request_bank_sign_in")!;
    expect(get.annotations).toStrictEqual({ readOnlyHint: true });
    expect(ask.annotations).toStrictEqual({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
    for (const part of ["last sync", "not a live check", "needsSignIn", "won't update", "available"]) expect(get.description).toContain(part);
    for (const part of ["needsSignIn", "exactly as returned", "Continue to Plaid", "Banks", "Plaid's page", "get_bank_connections"]) expect(ask.description).toContain(part);
    expect(Object.keys(get.inputSchema.properties ?? {})).toEqual([]);
    expect(Object.keys(ask.inputSchema.properties ?? {})).toEqual(["bankId"]);
    expect(ask.inputSchema.required).toEqual(["bankId"]);
  });

  it("reports the banks and hands over a link", async () => {
    await serve(true);
    banks.sync({ refresh: false });
    await expect.poll(() => banks.state().status).toBe("idle");
    const connections = await run("get_bank_connections");
    expect(read(connections)).toMatchObject({
      available: true,
      banks: [{ id: "item-1", needsSignIn: true, untrusted: { name: "Platypus" } }, { id: "item-2", needsSignIn: false }],
    });
    const asked = await run("request_bank_sign_in", { bankId: "item-1" });
    expect(read(asked)).toStrictEqual({ link: "https://secure.plaid.com/hl/again", untrusted: { name: "Platypus" } });
    expect(JSON.stringify([connections, asked])).not.toContain("MARK");
  });

  it("passes on refusals as errors", async () => {
    await serve(true);
    failed(await run("request_bank_sign_in", { bankId: "nope" }), "That bank isn't connected.");
    failed(await run("request_bank_sign_in", { bankId: "item-2" }), "That bank doesn't need a new sign-in.");
    expect((await run("request_bank_sign_in", { bankId: "../x" })).isError).toBe(true);
    expect(plaid.createSignInLink).not.toHaveBeenCalled();
  });

  it("says so in sample mode", async () => {
    await serve(false);
    expect(read(await run("get_bank_connections"))).toStrictEqual({ available: false, status: "idle", setup: null, banks: [] });
    failed(await run("request_bank_sign_in", { bankId: "item-1" }), "Bank connections aren't available: the app is showing the sample data.");
  });
});
