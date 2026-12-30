// Spec 022, AC14: submit_receipt, called by an SDK client against a running app server.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createEmail, type Email } from "../../server/src/email.ts";
import { createSampleSource } from "../../server/src/sample-mail.ts";
import { startServer, type RunningServer } from "../../server/src/server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "../../server/src/storage.ts";
import { createMcpServer, NOTICE } from "./server.ts";

const AGENT = "b2".repeat(32);
let base: string;
let app: RunningServer;
let email: Email;
let client: Client;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-mcp-receipts-"));
  await writeFile(join(base, "index.html"), "x");
  await writeDataFile(base, ACCOUNTS_FILE, [{ id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 1, creditLimitCents: null }]);
  await writeTransactions(base, "2026-01", [{ id: "t1", accountId: "a1", date: "2026-01-01", amountCents: -100, description: "d", merchant: "m", pending: false, pendingTransactionId: null }]);
  email = await createEmail({ source: createSampleSource(async () => "2026-01-31"), sample: true, configDir: base, fileName: "x.json" });
  app = await startServer({ port: 0, webRoot: base, api: { token: "0f".repeat(32), agentToken: AGENT, dir: base, email } });
  await writeFile(join(base, "agent-session.json"), JSON.stringify({ port: app.port, token: AGENT }));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  client = new Client({ name: "test", version: "0" });
  await createMcpServer(base).connect(serverSide);
  await client.connect(clientSide);
});
afterEach(async () => {
  await client?.close();
  await app?.close();
  await email?.close();
  await rm(base, { recursive: true, force: true });
});

type Result = { content: { text: string }[]; isError?: boolean };
const run = async (name: string, args: Record<string, unknown>) => (await client.callTool({ name, arguments: args })) as Result;

describe("submit_receipt", () => {
  it("is the only receipt tool, with its rules in its description", async () => {
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(25);
    expect(tools.map((t) => t.name).sort()).toEqual([...AGENT_TOOL_NAMES].sort());
    expect(tools.filter((t) => /receipt$|approve|reject|attach|unmatch/.test(t.name)).map((t) => t.name)).toEqual(["submit_receipt"]);
    const tool = tools.find((t) => t.name === "submit_receipt")!;
    expect(tool.annotations).toEqual({ readOnlyHint: false, destructiveHint: false, idempotentHint: true });
    expect(tool._meta).toEqual({ "anthropic/maxResultSizeChars": 500_000 });
    for (const part of ["submitted: true", "not a subtotal", "forwarded", "refunds", "card or loan payment", "never say it was recorded"]) {
      expect(tool.description).toContain(part);
    }
    expect(Object.keys(tool.inputSchema.properties ?? {}).sort()).toEqual(["amount", "date", "inboxId", "merchant", "messageId"]);
  });

  it("sends the receipt to the app and passes on its refusal", async () => {
    const inboxId = email.state().inboxes[0]!.id;
    const args = { inboxId, messageId: "1-10", merchant: "QuickRide", amount: "15.40", date: "2026-01-30" };
    const result = await run("submit_receipt", args);
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0]!.text.slice(NOTICE.length + 1))).toEqual({ result: "suggested", mentionsRefund: false, possibleDuplicate: false });
    await expect(run("submit_receipt", args)).resolves.toMatchObject(
      { isError: true, content: [{ text: "That email was already submitted. Don't submit it again." }] });
  });
});
