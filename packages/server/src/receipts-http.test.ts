// Spec 022, AC13 and AC14: the five receipt routes and the `submitted` mark.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Receipt } from "@finapp/shared/schemas";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { markSubmitted, readAgentEmail, type SearchEmailReport } from "./email-api.ts";
import { createEmail, type Email } from "./email.ts";
import { createSampleSource } from "./sample-mail.ts";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, readDataFile, RECEIPTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "a1".repeat(32);
const AGENT = "b2".repeat(32);
const INBOX = "00000000-0000-4000-8000-000000000001";
const ID = "66666666-6666-4666-8666-666666666666";
const waiting: Receipt = {
  id: ID, inboxId: INBOX, messageId: "1-8", fingerprint: "c".repeat(64), subject: "Your receipt",
  receivedAt: "2026-03-10T12:00:00.000Z", merchant: "Shop", amountCents: 2250, date: "2026-03-10", mentionsRefund: false,
  status: "open", transactionId: null, declinedIds: [],
};
const bankTx = (id: string, amountCents: number) => ({
  id, accountId: "a1", date: "2026-03-11", amountCents, description: "d", merchant: "Shop", pending: false, pendingTransactionId: null,
});

let base: string;
let dir: string;
let email: Email;
let server: RunningServer;
let without: RunningServer;

beforeAll(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-receipts-http-"));
  dir = join(base, "data");
  await writeFile(join(base, "index.html"), "x");
  email = await createEmail({ source: createSampleSource(async () => "2026-03-11"), sample: true, configDir: base, fileName: "x.json" });
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir, email } });
  without = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterAll(async () => {
  await server?.close();
  await without?.close();
  await email?.close();
  await rm(base, { recursive: true, force: true });
});
beforeEach(async () => {
  await rm(dir, { recursive: true, force: true });
  await writeDataFile(dir, ACCOUNTS_FILE, [{ id: "a1", name: "Checking", institution: "Bank", type: "checking", balanceCents: 1, creditLimitCents: null }]);
  await writeTransactions(dir, "2026-03", [bankTx("t1", -2250), bankTx("t2", -2250)]);
  await writeTransactions(dir, "2026-01", [{ ...bankTx("t0", -1), date: "2026-01-01" }]);
  await writeDataFile(dir, RECEIPTS_FILE, [waiting]);
});

type Reply = { status: number; body: string };
function send(path: string, options: { method?: string; token?: string | null; body?: string; on?: RunningServer } = {}): Promise<Reply> {
  const { method = "POST", token = TOKEN, body, on = server } = options;
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: on.port, path, method, headers: {
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    } }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => resolve({ status: res.statusCode!, body: text }));
    });
    req.on("error", reject);
    req.end(body);
  });
}
const files = async () => Promise.all((await readdir(dir, { recursive: true, withFileTypes: true }))
  .filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort().map(async (f) => [f, await readFile(f, "utf8")]));

const submission = { inboxId: INBOX, messageId: "1-10", merchant: "QuickRide", amount: "15.40", date: "2026-03-10" };
const ROUTES = [
  { path: "/api/agent/submit-receipt", token: AGENT, other: TOKEN, body: submission, bad: { ...submission, amount: "MARK" }, field: "amount" },
  { path: "/api/receipts/approve", token: TOKEN, other: AGENT, body: { id: ID, merchant: "Shop", amount: "22.50", date: "2026-03-10" }, bad: { id: ID, merchant: "MARK\u0000", amount: "1", date: "2026-03-10" }, field: "merchant" },
  { path: "/api/receipts/reject", token: TOKEN, other: AGENT, body: { id: ID }, bad: { id: "MARK" }, field: "id" },
  { path: "/api/receipts/unmatch", token: TOKEN, other: AGENT, body: { id: ID }, bad: { id: "MARK" }, field: "id" },
  { path: "/api/receipts/attach", token: TOKEN, other: AGENT, body: { id: ID, transactionId: "t2" }, bad: { id: ID, transactionId: "M".repeat(201) }, field: "transactionId" },
];

describe.each(ROUTES)("$path", ({ path, token, other, body, bad, field }) => {
  it("succeeds with its own token", async () => {
    const reply = await send(path, { token, body: JSON.stringify(body) });
    expect(reply.status).toBe(200);
    const json = JSON.parse(reply.body);
    if (token === AGENT) expect(json).toEqual({ result: "suggested", mentionsRefund: false, possibleDuplicate: false });
    else expect(json).toHaveProperty("receiptChoices");
  });

  it("refuses another method, no token and the other token", async () => {
    const before = await files();
    expect((await send(path, { method: "GET", token })).status).toBe(405);
    expect((await send(path, { token: null, body: JSON.stringify(body) })).status).toBe(401);
    expect((await send(path, { token: other, body: JSON.stringify(body) })).status).toBe(401);
    expect(await files()).toEqual(before);
  });

  it("refuses bad input without echoing it", async () => {
    const before = await files();
    await expect(send(path, { token, body: JSON.stringify(bad) })).resolves.toEqual({ status: 400, body: `Invalid input: ${field}` });
    await expect(send(path, { token, body: JSON.stringify({ ...body, MARK: 1 }) })).resolves.toEqual({ status: 400, body: "Invalid input" });
    await expect(send(path, { token, body: "{MARK" })).resolves.toEqual({ status: 400, body: "Invalid input" });
    expect(await files()).toEqual(before);
  });
});

describe("the routes", () => {
  it("do what they say", async () => {
    await send("/api/receipts/attach", { body: JSON.stringify({ id: ID, transactionId: "t2" }) });
    expect((await readDataFile(dir, RECEIPTS_FILE))[0]).toMatchObject({ status: "attached", transactionId: "t2" });
    await send("/api/receipts/unmatch", { body: JSON.stringify({ id: ID }) });
    expect((await readDataFile(dir, RECEIPTS_FILE))[0]).toMatchObject({ status: "attached", transactionId: "t1", declinedIds: ["t2"] });
    await expect(send("/api/receipts/reject", { body: JSON.stringify({ id: ID }) })).resolves.toEqual(
      { status: 404, body: "That receipt is no longer waiting." });
  });

  it("answers 404 for a submission without email, and 400 with the inbox's message", async () => {
    await expect(send("/api/agent/submit-receipt", { on: without, token: AGENT, body: JSON.stringify(submission) })).resolves.toEqual(
      { status: 404, body: "Not found" });
    await expect(send("/api/agent/submit-receipt", { token: AGENT, body: JSON.stringify({ ...submission, messageId: "1-99" }) })).resolves.toEqual(
      { status: 400, body: "That email is no longer there. Search again." });
  });

  it("answers 500 for damaged receipts", async () => {
    await writeFile(join(dir, RECEIPTS_FILE.name), "MARK");
    const reply = await send("/api/receipts/reject", { body: JSON.stringify({ id: ID }) });
    expect(reply).toEqual({ status: 500, body: "email-receipts.json is damaged: not valid JSON" });
  });
});

describe("search_email's submitted mark", () => {
  const report: SearchEmailReport = {
    total: 2, nextOffset: null,
    messages: ["1-8", "1-9"].map((messageId) => ({ messageId, receivedAt: "r", attachments: 0, untrusted: { senderName: "n", senderAddress: "a", subject: "s" } })),
  };

  it("is true only for the same inbox and message", () => {
    const marked = markSubmitted(report, INBOX, [{ ...waiting, status: "rejected" }]);
    expect(marked.messages.map((m) => m.submitted)).toEqual([true, false]);
    expect(marked.messages[0]).toStrictEqual({ ...report.messages[0], submitted: true });
    expect(markSubmitted(report, "other", [waiting]).messages.map((m) => m.submitted)).toEqual([false, false]);
    expect(report.messages[0]).not.toHaveProperty("submitted");
  });

  it("comes with a search, and damaged receipts are a 500", async () => {
    const inboxId = email.state().inboxes[0]!.id;
    const reply = await readAgentEmail(email, "/api/agent/search-email", `inboxId=${inboxId}&limit=3`, dir);
    expect(JSON.parse(reply.body).messages.map((m: { messageId: string; submitted: boolean }) => [m.messageId, m.submitted]))
      .toEqual([["1-10", false], ["1-9", false], ["1-8", true]]);
    await writeFile(join(dir, RECEIPTS_FILE.name), "[{}]");
    const damaged = await readAgentEmail(email, "/api/agent/search-email", `inboxId=${inboxId}`, dir);
    expect(damaged.status).toBe(500);
    expect(damaged.body).toContain("email-receipts.json is damaged");
  });
});
