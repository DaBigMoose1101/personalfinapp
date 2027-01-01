// AC7, AC9 (relabeling) and AC10, over real HTTP.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);

let base: string;
let dir: string;
let server: RunningServer;

async function start(withData: boolean) {
  base = await mkdtemp(join(tmpdir(), "finapp-limit-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  if (withData) {
    await writeDataFile(dir, ACCOUNTS_FILE, [
      { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500000, creditLimitCents: null },
    ]);
    for (const month of ["01", "02", "03"]) {
      await writeTransactions(dir, `2026-${month}`, [
        { id: `t${month}`, accountId: "a1", date: `2026-${month}-05`, amountCents: 100000, description: "PAY", merchant: "Employer", pending: false, pendingTransactionId: null },
      ]);
    }
  }
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
}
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

async function snapshot() {
  const entries = await readdir(base, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}

const PATH = "/api/agent/spending-limit";
/** So a refusal only counts when the route itself works. */
const works = async () => expect((await send(PATH, AGENT)).status).toBe(200);

describe("GET /api/agent/spending-limit", () => {
  beforeEach(() => start(true));

  it("replies with the report, uncached, and writes nothing", async () => {
    const before = await snapshot();
    const reply = await send(PATH, AGENT);
    expect(reply.status).toBe(200);
    expect(reply.headers["cache-control"]).toBe("no-store");
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    const report = JSON.parse(reply.body);
    expect(report).toMatchObject({
      asOf: "2026-03-05",
      limit: { month: "2026-03", income: "$1,000.00", items: [{ untrusted: { name: "Employer" } }] },
    });
    expect(Object.keys(report.limit)).toEqual(["month", "daysLeft", "income", "bills", "debt", "savings", "spent", "left", "perDay", "perWeek", "shortfall", "items", "assumptions"]);
    expect((await send("/api/overview", TOKEN)).status).toBe(200);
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

  it("puts the limit in the overview, recomputed after a label change", async () => {
    const before = JSON.parse((await send("/api/overview", TOKEN)).body).spendingLimit;
    expect(before).toMatchObject({ asOf: "2026-03-05", limit: { month: "2026-03", incomeCents: 100000 } });
    let after = before;
    for (const transactionId of ["t01", "t02", "t03"]) {
      const reply = await send("/api/label", TOKEN, "POST", { transactionId, category: "transfer" });
      expect(reply.status).toBe(200);
      after = JSON.parse(reply.body).spendingLimit;
    }
    expect(after).toEqual({ asOf: "2026-03-05", limit: null });
  });
});

describe("with an empty data directory", () => {
  beforeEach(() => start(false));

  it("has no date and no limit", async () => {
    const reply = await send(PATH, AGENT);
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ asOf: null, limit: null, week: expect.objectContaining({ newestDate: null, spent: "$0.00", budget: null }) });
  });
});
