// Spec 015, AC6 and AC7: the six metric routes, over real HTTP.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeMetric, writeProposal, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const PROPOSAL = "11111111-1111-4111-8111-111111111111";
const METRIC = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const GONE = "That suggestion is no longer waiting.";
const LIMIT = 256 * 1024;
const spec = { name: "Saved", operation: "sum" as const, of: "out" as const, groupBy: "none" as const, months: 3, fullMonths: false };

const POSTS = [
  { path: "/api/agent/propose-metric", token: AGENT, other: TOKEN, file: `metrics/${METRIC}.json`, body: { name: "New", operation: "count", of: "out" } },
  { path: "/api/metrics/add", token: TOKEN, other: AGENT, file: `metrics/${METRIC}.json`, body: { ...spec, name: "Added" } },
  { path: "/api/metrics/approve", token: TOKEN, other: AGENT, file: `proposals/${PROPOSAL}.json`, body: { id: PROPOSAL } },
  { path: "/api/metrics/reject", token: TOKEN, other: AGENT, file: `proposals/${PROPOSAL}.json`, body: { id: PROPOSAL } },
  { path: "/api/metrics/remove", token: TOKEN, other: AGENT, file: null, body: { id: METRIC } },
];
const route = (path: string) => POSTS.find((r) => r.path === path)!;

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-metrics-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  await writeMetric(dir, METRIC, spec);
  await writeProposal(dir, PROPOSAL, { kind: "metric", metric: { ...spec, name: "Waiting" } });
  await writeProposal(dir, OTHER, { kind: "rule", merchant: "Shop", category: "shopping" });
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(path: string, body: string | Buffer | undefined, token: string | null, extra: Record<string, string> = {}, method = "POST"): Promise<Reply> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", fail);
    req.end(body);
  });
}
const post = (path: string, body: unknown = route(path).body) => send(path, JSON.stringify(body), route(path).token);
const getMetrics = (token: string | null = AGENT, extra: Record<string, string> = {}, method = "GET", query = "") =>
  send(`/api/agent/metrics${query}`, undefined, token, extra, method);

async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}

function expectError(reply: Reply, status: number, body: string) {
  expect([reply.status, reply.body]).toEqual([status, body]);
  expect(reply.headers["content-type"]).toBe("text/plain; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
}

function json(reply: Reply) {
  expect([reply.status, reply.status === 200 ? "" : reply.body]).toEqual([200, ""]);
  expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
  expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  return JSON.parse(reply.body);
}

describe("success", () => {
  it("suggests for the agent", async () => {
    expect(json(await post("/api/agent/propose-metric"))).toEqual({
      status: "waiting for the user's approval", proposalId: expect.any(String),
    });
  });

  it("reports the metrics to the agent", async () => {
    const report = json(await getMetrics());
    expect(report.metrics[0].rows).toEqual([{ group: null, value: "$1.00", percent: null }]);
    expect(report.waiting[0].untrusted.name).toBe("Waiting");
  });

  it("adds, approves, rejects and removes, returning the overview", async () => {
    const names = (list: { spec: { name: string } }[]) => list.map((m) => m.spec.name);
    expect(names(json(await post("/api/metrics/add")).metrics)).toEqual(["Added", "Saved"]);
    const approved = json(await post("/api/metrics/approve"));
    expect(names(approved.metrics)).toEqual(["Added", "Saved", "Waiting"]);
    expect(approved.metricProposals).toEqual([]);
    expect(names(json(await post("/api/metrics/remove")).metrics)).toEqual(["Added", "Waiting"]);
    await writeProposal(dir, PROPOSAL, { kind: "metric", metric: { ...spec, name: "Again" } });
    expect(json(await post("/api/metrics/reject")).metricProposals).toEqual([]);
  });
});

describe("refusals", () => {
  it.each(POSTS)("$path refuses a wrong or missing token", async ({ path, body, other, token }) => {
    const before = await snapshot();
    for (const wrong of [other, "cc".repeat(32), null]) {
      expectError(await send(path, JSON.stringify(body), wrong), 401, "Unauthorized");
    }
    expect(await snapshot()).toEqual(before);
    json(await send(path, JSON.stringify(body), token));
  });

  it.each(POSTS)("$path refuses a wrong Host or Origin", async ({ path, body, token }) => {
    const before = await snapshot();
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }, { Origin: "null" }] as Record<string, string>[]) {
      const reply = await send(path, JSON.stringify(body), token, extra);
      expect([reply.status, reply.body]).toEqual([403, "Forbidden"]);
    }
    expect(await snapshot()).toEqual(before);
    json(await send(path, JSON.stringify(body), token));
  });

  it.each(POSTS)("$path allows only POST", async ({ path, body, token }) => {
    for (const method of ["GET", "PUT", "DELETE", "OPTIONS"]) {
      const reply = await send(path, undefined, token, {}, method);
      expect([reply.status, reply.body, reply.headers.allow]).toEqual([405, "Method not allowed", "POST"]);
    }
    json(await send(path, JSON.stringify(body), token));
  });

  it.each(POSTS)("$path refuses bad input without echoing it, and a huge body", async ({ path, body, token }) => {
    const before = await snapshot();
    for (const text of ["", "{nope", "SECRETMARKER"]) expectError(await send(path, text, token), 400, "Invalid input");
    for (const value of [{ SECRETMARKER: 1 }, { ...body, SECRETMARKER: 1 }, "SECRETMARKER", null, []]) {
      const reply = await send(path, JSON.stringify(value), token);
      expect(reply.status).toBe(400);
      expect(reply.body).toMatch(/^Invalid input(: [a-zA-Z0-9.]+)?$/);
      expect(reply.body).not.toContain("SECRETMARKER");
    }
    expectError(await send(path, Buffer.alloc(LIMIT + 1, "x"), token), 413, "Request too large");
    expect(await snapshot()).toEqual(before);
    json(await send(path, JSON.stringify(body), token));
  });

  it("names the field that failed", async () => {
    expectError(await post("/api/metrics/add", { ...spec, months: 40 }), 400, "Invalid input: months");
    expectError(await post("/api/metrics/remove", { id: "../rules" }), 400, "Invalid input: id");
    expectError(await post("/api/agent/propose-metric", { name: "x", operation: "ratio", of: "out" }), 400, "Invalid input: ratioTo");
  });

  it("guards the metrics report the same way, and writes nothing", async () => {
    const before = await snapshot();
    for (const token of [TOKEN, "cc".repeat(32), null]) expectError(await getMetrics(token), 401, "Unauthorized");
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }] as Record<string, string>[]) {
      expect((await getMetrics(AGENT, extra)).status).toBe(403);
    }
    for (const method of ["POST", "PUT", "DELETE"]) {
      const reply = await getMetrics(AGENT, {}, method);
      expect([reply.status, reply.headers.allow]).toEqual([405, "GET, HEAD"]);
    }
    expectError(await getMetrics(AGENT, {}, "GET", "?SECRETMARKER=1"), 400, "Invalid input");
    json(await getMetrics());
    expect(await snapshot()).toEqual(before);
  });

  it("refuses ids of another kind, and other routes refuse a metric suggestion", async () => {
    const before = await snapshot();
    for (const path of ["/api/metrics/approve", "/api/metrics/reject"]) {
      for (const id of [OTHER, METRIC]) expectError(await post(path, { id }), 404, GONE);
    }
    expectError(await post("/api/metrics/remove", { id: PROPOSAL }), 404, "That metric no longer exists.");
    for (const [path, body] of [
      ["/api/plans/reject", { id: PROPOSAL }], ["/api/rules/approve", { id: PROPOSAL }], ["/api/rules/reject", { id: PROPOSAL }],
      ["/api/budgets/approve", { id: PROPOSAL, monthlyLimit: "1" }],
      ["/api/goals/approve", { id: PROPOSAL, targetAmount: "1", targetDate: null }],
    ] as [string, unknown][]) {
      expectError(await send(path, JSON.stringify(body), TOKEN), 404, GONE);
    }
    expect(await snapshot()).toEqual(before);
  });

  it.each([`metrics/${METRIC}.json`, `proposals/${PROPOSAL}.json`])("answers 500 for a damaged %s without its contents", async (file) => {
    await writeFile(join(dir, file), "SECRETMARKER");
    const before = await snapshot();
    const message = `${file} is damaged: not valid JSON`;
    expectError(await getMetrics(), 500, message);
    expectError(await send("/api/overview", undefined, TOKEN, {}, "GET"), 500, message);
    expectError(await post("/api/agent/propose-metric"), 500, message);
    expect(await snapshot()).toEqual(before);
  });
});
