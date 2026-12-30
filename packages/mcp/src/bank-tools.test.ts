// Spec 018 and 019: the bank tool, and what no tool can do, called by an SDK client against a running app server.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createBanks, type Banks } from "../../server/src/banks.ts";
import { createEmail } from "../../server/src/email.ts";
import { createSampleSource, SAMPLE_ACCOUNT } from "../../server/src/sample-mail.ts";
import { fakeClient, snapshot } from "../../server/src/fake-plaid.ts";
import { plaidItemsFile, plaidSlotsFile } from "../../server/src/plaid-files.ts";
import { startServer, type RunningServer } from "../../server/src/server.ts";
import { writeDataFile } from "../../server/src/storage.ts";
import { createMcpServer, NOTICE } from "./server.ts";

const PLAID_ITEMS_FILE = plaidItemsFile("plaid-items.production.json");
const SLOTS_FILE = plaidSlotsFile("plaid-slots.production.json");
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
  await writeDataFile(join(base, "config"), SLOTS_FILE, [{ usedAt: "2026-01-01T00:00:00.000Z", institution: "Platypus" }]);
  plaid = fakeClient();
  plaid.needsSignIn.mockImplementation(async (token) => token === "access-MARK-1");
  banks = await createBanks({
    itemsFile: PLAID_ITEMS_FILE.name,
    slotsFile: SLOTS_FILE.name,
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
  const email = await createEmail({ source: createSampleSource(async () => null), sample: true, configDir: base, fileName: "x.json" });
  const app = await startServer({ port: 0, webRoot: base, api: { token: "0f".repeat(32), agentToken: AGENT, dir: join(base, "sandbox"), banks: sandbox ? banks : undefined, email } });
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

describe("the bank tool", () => {
  it("is one of twenty-five, and no tool signs in", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(25);
    expect(tools.map((t) => t.name)).not.toContain("request_bank_sign_in");
    const get = tools.find((t) => t.name === "get_bank_connections")!;
    expect(get.annotations).toStrictEqual({ readOnlyHint: true });
    for (const part of ["last sync", "not a live check", "needsSignIn", "won't update", "available"]) expect(get.description).toContain(part);
    expect(get.description).toContain('You can\'t sign in, connect or sync a bank: tell the user to press "Sign in again" under "Banks" in the dashboard.');
    expect(Object.keys(get.inputSchema.properties ?? {})).toEqual([]);
  });

  it("can't be called under the removed name", async () => {
    await serve(true);
    const outcome = await client.callTool({ name: "request_bank_sign_in", arguments: { bankId: "item-1" } })
      .then((r) => r as Result, (error: unknown) => ({ isError: true, content: [{ text: String(error) }] }));
    expect(outcome.isError).toBe(true);
    expect(outcome.content[0]!.text).toContain("request_bank_sign_in");
    for (const fn of Object.values(plaid)) expect(fn).not.toHaveBeenCalled();
  });

  it("reports how fresh each bank is, with no id, link or slot", async () => {
    await serve(true);
    banks.sync({ refresh: false });
    await expect.poll(() => banks.state().status).toBe("idle");
    const result = await run("get_bank_connections");
    const reply = read(result) as { banks: object[] };
    expect(reply).toMatchObject({
      available: true,
      banks: [{ needsSignIn: true, untrusted: { name: "Platypus" } }, { needsSignIn: false }],
    });
    for (const one of reply.banks) expect(Object.keys(one).sort()).toEqual(["lastSyncedAt", "needsSignIn", "problem", "untrusted"]);
    for (const part of ["MARK", "item-1", "plaid.com", "slots"]) expect(JSON.stringify(result)).not.toContain(part);
  });

  it("says so in sample mode", async () => {
    await serve(false);
    expect(read(await run("get_bank_connections"))).toStrictEqual({ available: false, status: "idle", setup: null, banks: [] });
  });
});

describe("no tool reaches the bank", () => {
  const args: Record<string, Record<string, unknown>> = {
  search_email: { inboxId: SAMPLE_ACCOUNT.id },
  read_email: { inboxId: SAMPLE_ACCOUNT.id, messageId: "1-1" },
  submit_receipt: { inboxId: SAMPLE_ACCOUNT.id, messageId: "1-1", merchant: "Shop", amount: "1.00", date: "2026-01-01" },
    label_transactions: { labels: [{ transactionId: "t1", category: "fees" }] },
    propose_merchant_rule: { merchant: "Shop", category: "fees" },
    save_chart: { title: "Dining", type: "bar", show: ["out"], groupBy: "month" },
    remove_chart: { chartId: "11111111-1111-4111-8111-111111111111" },
    propose_budget: { category: "dining", monthlyLimit: "450.00" },
    propose_goal: { name: "Vacation", targetAmount: "5000.00" },
    propose_metric: { name: "Spent", operation: "sum", of: "out" },
    export_data: { dataSet: "accounts" },
  };

  it("calls no Plaid method and changes no connection, whatever tool is called", async () => {
    await serve(true);
    banks.sync({ refresh: false });
    await expect.poll(() => banks.state().status).toBe("idle");
    expect(banks.state().banks.map((b) => b.needsSignIn)).toEqual([true, false]);
    for (const fn of Object.values(plaid)) fn.mockClear();
    const state = banks.state();
    const config = await snapshot(join(base, "config"));
    expect(Object.keys(config).sort()).toEqual([PLAID_ITEMS_FILE.name, SLOTS_FILE.name]);

    const { tools } = await client.listTools();
    expect(tools).toHaveLength(25);
    for (const tool of tools) {
      const result = await run(tool.name, args[tool.name]);
      // The chart to remove doesn't exist and the receipt isn't in the email; every other call succeeds.
      if (!["remove_chart", "submit_receipt"].includes(tool.name)) expect(result.isError, `${tool.name}: ${result.content[0]!.text}`).toBeFalsy();
      for (const part of ["MARK", "plaid.com", "item-1"]) expect(result.content[0]!.text).not.toContain(part);
    }

    for (const fn of Object.values(plaid)) expect(fn).not.toHaveBeenCalled();
    expect(banks.state()).toStrictEqual(state);
    expect(await snapshot(join(base, "config"))).toEqual(config);
  });
});
