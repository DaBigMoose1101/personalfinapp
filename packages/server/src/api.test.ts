import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type ApiOptions, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const TOKEN = "0f".repeat(32);
const AUTH = { Authorization: `Bearer ${TOKEN}` };
const MARKER = "SECRETMARKER";

const ACCOUNT: Account = {
  id: "a1", name: "Checking é", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null,
};
const TX: Transaction = {
  id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop",
  pending: false, pendingTransactionId: null,
};

let base: string;
let webRoot: string;
let dir: string;
const servers: RunningServer[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-api-"));
  webRoot = join(base, "dist");
  dir = join(base, "sample");
  await mkdir(join(webRoot, "api"), { recursive: true });
  await writeFile(join(webRoot, "index.html"), "<title>page</title>");
  // Files under /api in the web root must never be served.
  await writeFile(join(webRoot, "api", "overview"), MARKER);
  await writeFile(join(webRoot, "api", "other"), MARKER);
  await writeFile(join(webRoot, "apix"), "static");
  await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
  await writeTransactions(dir, "2026-02", [TX]);
});

afterEach(async () => {
  for (const server of servers.splice(0)) await server.close();
  await rm(base, { recursive: true, force: true });
});

async function start(api?: ApiOptions): Promise<RunningServer> {
  const server = await startServer({ port: 0, webRoot, api });
  servers.push(server);
  return server;
}

const withData = () => start({ token: TOKEN, dir });

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(server: RunningServer, path: string, options: { method?: string; headers?: Record<string, string> } = {}): Promise<Reply> {
  return new Promise((done, fail) => {
    const req = request(
      { host: "127.0.0.1", port: server.port, path, method: options.method ?? "GET", headers: options.headers, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
      },
    );
    req.on("error", fail);
    req.end();
  });
}

function expectApiHeaders(headers: IncomingHttpHeaders): void {
  expect(headers["content-security-policy"]).toBe(CSP);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["cache-control"]).toBe("no-store");
  expect(Object.keys(headers).filter((name) => name.startsWith("access-control-"))).toEqual([]);
}

function expectError(reply: Reply, status: number, body: string): void {
  expect(reply.status).toBe(status);
  expect(reply.body).toBe(body);
  expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expectApiHeaders(reply.headers);
}

describe("GET /api/overview", () => {
  it("replies with the Overview as JSON", async () => {
    const reply = await send(await withData(), "/api/overview", { headers: AUTH });
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(reply.headers["content-length"]).toBe(String(Buffer.byteLength(reply.body)));
    expectApiHeaders(reply.headers);
    expect(JSON.parse(reply.body)).toEqual({
      accounts: [ACCOUNT],
      transactions: [{ ...TX, category: null, receipt: null }],
      cashFlow: [{ month: "2026-02", inCents: 0, outCents: 100, netCents: -100 }],
      categories: [],
      spending: [{ month: "2026-02", total: "$1.00", groups: [{ category: null, amount: "$1.00", share: "100.0%", count: 1 }] }],
      rules: [],
      ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], metrics: [], metricProposals: [], receiptSuggestions: [], receiptChoices: [],
      forecast: { asOf: "2026-02-01", recurring: [], unavailable: "short-history", forecast: null },
      spendingLimit: { asOf: "2026-02-01", limit: null },
      weeklyBudget: expect.objectContaining({ newestDate: "2026-02-01", budget: null }),
      costCuts: expect.objectContaining({ asOf: "2026-02-01", months: [], cuts: [] }),
      debtPayoff: expect.objectContaining({ asOf: "2026-02-01", debts: [], highestRate: null }),
      revision: expect.any(Number),
      charts: [],
      dataSet: "sample",
      exportsDir: join(dir, "exports"),
    });
  });

  it("removes the query before matching the path", async () => {
    expect((await send(await withData(), "/api/overview?x=1&y=/..", { headers: AUTH })).status).toBe(200);
  });

  it("reads the data again on each request", async () => {
    const server = await withData();
    await send(server, "/api/overview", { headers: AUTH });
    await writeDataFile(dir, ACCOUNTS_FILE, []);
    expect(JSON.parse((await send(server, "/api/overview", { headers: AUTH })).body).accounts).toEqual([]);
  });

  it("gives empty arrays when there is no data directory", async () => {
    const server = await start({ token: TOKEN, dir: join(base, "none") });
    const reply = await send(server, "/api/overview", { headers: AUTH });
    expect(JSON.parse(reply.body)).toEqual({ accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], metrics: [], metricProposals: [], receiptSuggestions: [], receiptChoices: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: expect.objectContaining({ newestDate: null, spentCents: 0, budget: null }), costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: expect.objectContaining({ asOf: null, debts: [], highestRate: null }), revision: expect.any(Number), charts: [], dataSet: "sample", exportsDir: join(base, "none", "exports") });
  });

  it("answers HEAD with no body", async () => {
    const reply = await send(await withData(), "/api/overview", { method: "HEAD", headers: AUTH });
    expect(reply.status).toBe(200);
    expect(reply.body).toBe("");
    expectApiHeaders(reply.headers);
  });
});

describe("/api refusals", () => {
  it.each(["/api", "/api/", "/api/overview", "/api/other"])("answers 404 to %s when there is no api", async (path) => {
    const server = await start();
    expectError(await send(server, path, { headers: AUTH }), 404, "Not found");
    expectError(await send(server, path), 404, "Not found");
  });

  it.each<[string, Record<string, string>]>([
    ["no header", {}],
    ["an empty header", { Authorization: "" }],
    ["an empty token", { Authorization: "Bearer " }],
    ["a wrong token", { Authorization: `Bearer ${"1".repeat(64)}` }],
    ["a prefix of the token", { Authorization: `Bearer ${TOKEN.slice(0, 32)}` }],
    ["no Bearer", { Authorization: TOKEN }],
    ["another scheme", { Authorization: `Basic ${TOKEN}` }],
    ["a cookie", { Cookie: `finapp-token=${TOKEN}` }],
  ])("answers 401 to %s, on every /api path", async (_name, headers) => {
    const server = await withData();
    for (const path of ["/api", "/api/", "/api/overview", "/api/other"]) {
      expectError(await send(server, path, { headers }), 401, "Unauthorized");
    }
  });

  it("does not take the token from the query string", async () => {
    const server = await withData();
    for (const path of [`/api/overview?token=${TOKEN}`, `/api/overview?Authorization=Bearer%20${TOKEN}`]) {
      expectError(await send(server, path), 401, "Unauthorized");
    }
  });

  it("allows nothing when the server's token is empty", async () => {
    const server = await start({ token: "", dir });
    for (const value of ["Bearer ", "Bearer", ""]) {
      expectError(await send(server, "/api/overview", { headers: { Authorization: value } }), 401, "Unauthorized");
    }
  });

  it.each(["/api", "/api/", "/api/other", "/api/overview/", "/api/overviewx", "/api/overview/..", "/api/../index.html"])(
    "answers 404 to %s with a valid token, never a file",
    async (path) => {
      expectError(await send(await withData(), path, { headers: AUTH }), 404, "Not found");
    },
  );

  it("still serves files outside /api", async () => {
    const server = await withData();
    const reply = await send(server, "/apix");
    expect(reply.body).toBe("static");
    expect(reply.headers["cache-control"]).toBe("no-cache");
    expect((await send(server, "/")).body).toBe("<title>page</title>");
  });

  it("checks Host, Origin and method first", async () => {
    const server = await withData();
    for (const headers of [{ ...AUTH, Host: "evil.com" }, { ...AUTH, Origin: "http://evil.com" }, { ...AUTH, Origin: "null" }]) {
      const reply = await send(server, "/api/overview", { headers });
      expect([reply.status, reply.body]).toEqual([403, "Forbidden"]);
    }
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const reply = await send(server, "/api/overview", { method, headers: AUTH });
      expect([reply.status, reply.body]).toEqual([405, "Method not allowed"]);
    }
  });
});

describe("/api with unreadable data", () => {
  it.each([
    ["accounts.json", `${MARKER}`, "accounts.json is damaged: not valid JSON"],
    ["accounts.json", `[{"id":"${MARKER}"}]`, "accounts.json is damaged: invalid value at 0.name"],
    ["labels.json", `{"${MARKER}":{"category":" ${MARKER}","setBy":"user"}}`, "labels.json is damaged: invalid value at *.category"],
    ["transactions/2026-02.jsonl", `{"${MARKER}":1}\n`, "transactions/2026-02.jsonl is damaged: line 1"],
  ])("answers 500 with the data file error for %s, without its contents", async (name, text, message) => {
    await writeFile(join(dir, name), text);
    const reply = await send(await withData(), "/api/overview", { headers: AUTH });
    expectError(reply, 500, message);
    expect(JSON.stringify(reply)).not.toContain(MARKER);
  });

  it("answers a bare 500 for any other failure", async () => {
    await rm(join(dir, "labels.json"), { force: true });
    await mkdir(join(dir, "labels.json"));
    const server = await withData();
    expectError(await send(server, "/api/overview", { headers: AUTH }), 500, "Internal error");
    expect((await send(server, "/")).status).toBe(200);
  });
});
