// AC7, AC8 and AC10: the debt routes over real HTTP.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyBankUpdate, fetchBank } from "./bank-sync.ts";
import { account, fakeClient } from "./fake-plaid.ts";
import { setDebtTerms, setExtraPayment } from "./debts.ts";
import { readOverview } from "./overview.ts";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, DEBT_INPUTS_FILE, LIABILITIES_FILE, readDataFile, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const EXTRA = "/api/debts/extra";
const TERMS = "/api/debts/terms";
const PATH = "/api/agent/debt-payoff";

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-debts-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "chk", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
    { id: "card", name: "Card", institution: "Test Bank", type: "credit", balanceCents: -100000, creditLimitCents: null },
    { id: "auto", name: "Auto Loan", institution: "Test Bank", type: "loan", balanceCents: -50000, creditLimitCents: null },
  ]);
  await writeDataFile(dir, LIABILITIES_FILE, [{ accountId: "card", aprPercent: 12, minimumPaymentCents: 10000, nextPaymentDueDate: null }]);
  await writeTransactions(dir, "2026-12", [
    { id: "t1", accountId: "chk", date: "2026-12-22", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(path: string, token: string | null, method = "GET", body?: unknown): Promise<Reply> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", fail);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const post = (path: string, body: unknown) => send(path, TOKEN, "POST", body);

async function snapshot() {
  const entries = await readdir(base, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}
const stored = () => readDataFile(dir, DEBT_INPUTS_FILE);
const revision = async () => JSON.parse((await send("/api/overview", TOKEN)).body).revision as number;

describe("POST /api/debts/extra and /api/debts/terms", () => {
  it("saves the extra payment, keeps terms, replies with the overview and raises the revision", async () => {
    await writeDataFile(dir, DEBT_INPUTS_FILE, { extraCents: 1, terms: [{ accountId: "auto", aprPercent: 6.9, minimumPaymentCents: null }] });
    const before = await revision();
    const reply = await post(EXTRA, { extraPayment: "$1,000.50" });
    expect(reply.status).toBe(200);
    const overview = JSON.parse(reply.body);
    expect(overview.debtPayoff.extraCents).toBe(100050);
    expect(overview.revision).toBeGreaterThan(before);
    expect(await stored()).toEqual({ extraCents: 100050, terms: [{ accountId: "auto", aprPercent: 6.9, minimumPaymentCents: null }] });
    expect((await post(EXTRA, { extraPayment: "0" })).status).toBe(200);
    expect((await stored()).extraCents).toBe(0);
  });

  it("appends, replaces in place and removes an account's terms", async () => {
    await writeDataFile(dir, DEBT_INPUTS_FILE, { extraCents: 700, terms: [] });
    const before = await revision();
    const first = await post(TERMS, { accountId: "auto", apr: "6.9%", minimumPayment: "325" });
    expect(first.status).toBe(200);
    expect(JSON.parse(first.body).revision).toBeGreaterThan(before);
    expect(JSON.parse(first.body).debtPayoff.monthlyCents).toBe(43200);
    await post(TERMS, { accountId: "card", apr: "0", minimumPayment: null });
    await post(TERMS, { accountId: "auto", apr: null, minimumPayment: "0" });
    expect(await stored()).toEqual({
      extraCents: 700,
      terms: [
        { accountId: "auto", aprPercent: null, minimumPaymentCents: 0 },
        { accountId: "card", aprPercent: 0, minimumPaymentCents: null },
      ],
    });
    expect((await post(TERMS, { accountId: "auto", apr: null, minimumPayment: null })).status).toBe(200);
    expect((await stored()).terms.map((t) => t.accountId)).toEqual(["card"]);
  });

  it.each(["gone", "chk", "__proto__"])("answers 404 for the account %s and writes nothing", async (accountId) => {
    const before = await snapshot();
    const reply = await post(TERMS, { accountId, apr: "1", minimumPayment: "1" });
    expect([reply.status, reply.body]).toEqual([404, "That debt no longer exists."]);
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    [EXTRA, {}],
    [EXTRA, { extraPayment: "-987654" }],
    [EXTRA, { extraPayment: 987654 }],
    [EXTRA, { extraPayment: "10000000.987654" }],
    [EXTRA, { extraPayment: "1", secretword: "987654" }],
    [TERMS, { accountId: "auto", apr: "987654", minimumPayment: null }],
    [TERMS, { accountId: "auto", apr: null, minimumPayment: "-987654" }],
    [TERMS, { accountId: "auto", apr: null }],
    [TERMS, { accountId: "", apr: null, minimumPayment: null }],
    [TERMS, { accountId: "987654".repeat(40), apr: null, minimumPayment: null }],
    [TERMS, { accountId: "auto", apr: "0".repeat(30), minimumPayment: null }],
  ])("answers 400 to bad input on %s (%#) without echoing it", async (path, body) => {
    const before = await snapshot();
    const reply = await post(path, body);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatch(/^Invalid input/);
    expect(reply.body).not.toContain("987654");
    expect(reply.body).not.toContain("secretword");
    expect(await snapshot()).toEqual(before);
  });

  it("refuses the agent's token and a missing one, writing nothing", async () => {
    const before = await snapshot();
    for (const token of [AGENT, null]) {
      expect((await send(EXTRA, token, "POST", { extraPayment: "1" })).status).toBe(401);
      expect((await send(TERMS, token, "POST", { accountId: "auto", apr: "1", minimumPayment: "1" })).status).toBe(401);
    }
    expect(await snapshot()).toEqual(before);
    expect((await post(EXTRA, { extraPayment: "1" })).status).toBe(200);
  });

  it("keeps the saved terms through a bank sync", async () => {
    await setExtraPayment(dir, { extraPayment: "25" });
    await setDebtTerms(dir, { accountId: "auto", apr: "6.9", minimumPayment: "325" });
    const before = await stored();
    const client = fakeClient();
    client.accounts.mockResolvedValue([account("fresh")]);
    const update = await fetchBank(client, { itemId: "item-1", accessToken: "a", institutionId: "ins_1", institution: "Test Bank" }, null, new AbortController().signal);
    await applyBankUpdate(dir, "item-1", update, new Date("2026-12-22T10:00:00.000Z"));
    expect(await stored()).toEqual(before);
  });
});

describe("a damaged debt-inputs.json", () => {
  it.each([
    "SECRETWORD",
    '{"extraCents":-1,"terms":[]}',
    '{"extraCents":0,"terms":[],"SECRETWORD":1}',
    '{"extraCents":0,"terms":[{"accountId":"SECRETWORD","aprPercent":101,"minimumPaymentCents":null}]}',
    '{"extraCents":0,"terms":[{"accountId":"a","aprPercent":1,"minimumPaymentCents":1},{"accountId":"a","aprPercent":2,"minimumPaymentCents":2}]}',
  ])("gives a DataFileError without its contents and is left alone (%#)", async (text) => {
    await writeFile(join(dir, "debt-inputs.json"), text);
    for (const attempt of [() => readOverview(dir), () => setExtraPayment(dir, { extraPayment: "1" })]) {
      const error = await attempt().then(() => null, (e: Error) => e);
      expect(error?.name).toBe("DataFileError");
      expect(error?.message).toContain("debt-inputs.json is damaged");
      expect(error?.message).not.toContain("SECRETWORD");
    }
    expect(await readFile(join(dir, "debt-inputs.json"), "utf8")).toBe(text);
  });
});

describe("GET /api/agent/debt-payoff", () => {
  const works = async () => expect((await send(PATH, AGENT)).status).toBe(200);

  it("replies with the report, uncached, and writes nothing", async () => {
    const before = await snapshot();
    const reply = await send(PATH, AGENT);
    expect(reply.status).toBe(200);
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    const report = JSON.parse(reply.body);
    expect(report).toMatchObject({ asOf: "2026-12-22", extraPayment: "$0.00", monthlyPayment: "$100.00" });
    expect(report.debts.map((d: { included: boolean }) => d.included)).toEqual([true, false]);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses a missing token and the dashboard's", async () => {
    await works();
    expect((await send(PATH, null)).status).toBe(401);
    expect((await send(PATH, TOKEN)).status).toBe(401);
  });

  it("refuses an unknown query key without echoing it", async () => {
    await works();
    const reply = await send(`${PATH}?secretword=1`, AGENT);
    expect(reply.status).toBe(400);
    expect(reply.body).not.toContain("secretword");
  });

  it("refuses POST", async () => {
    await works();
    expect((await send(PATH, AGENT, "POST", {})).status).toBe(405);
  });
});
