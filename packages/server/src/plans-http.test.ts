// AC6 to AC8: the eight plan routes, over real HTTP.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeProposal, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const BUDGET_ID = "11111111-1111-4111-8111-111111111111";
const GOAL_ID = "22222222-2222-4222-8222-222222222222";
const RULE_ID = "33333333-3333-4333-8333-333333333333";
const LIMIT = 256 * 1024;

const POSTS = [
  { path: "/api/agent/propose-budget", token: AGENT, other: TOKEN, file: "budgets.json", body: { category: "travel", monthlyLimit: "10" } },
  { path: "/api/agent/propose-goal", token: AGENT, other: TOKEN, file: "goals.json", body: { name: "Boat", targetAmount: "10" } },
  { path: "/api/budgets/approve", token: TOKEN, other: AGENT, file: "budgets.json", body: { id: BUDGET_ID, monthlyLimit: "500" } },
  { path: "/api/goals/approve", token: TOKEN, other: AGENT, file: "goals.json", body: { id: GOAL_ID, targetAmount: "9", targetDate: "2099-01-01" } },
  { path: "/api/plans/reject", token: TOKEN, other: AGENT, file: `proposals/${BUDGET_ID}.json`, body: { id: BUDGET_ID } },
  { path: "/api/budgets/remove", token: TOKEN, other: AGENT, file: "budgets.json", body: { category: "dining" } },
  { path: "/api/goals/remove", token: TOKEN, other: AGENT, file: "goals.json", body: { name: "Car" } },
];
const route = (path: string) => POSTS.find((r) => r.path === path)!;

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-plans-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  await writeFile(join(dir, "budgets.json"), '{"dining":100}\n');
  await writeFile(join(dir, "goals.json"), '{"Car":{"targetCents":100,"targetDate":null}}\n');
  await writeProposal(dir, BUDGET_ID, { kind: "budget", category: "dining", limitCents: 45000 });
  await writeProposal(dir, GOAL_ID, { kind: "goal", name: "Trip", targetCents: 500, targetDate: null });
  await writeProposal(dir, RULE_ID, { kind: "rule", merchant: "Shop", category: "shopping" });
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
const getPlans = (token: string | null = AGENT, extra: Record<string, string> = {}, method = "GET", query = "") =>
  send(`/api/agent/plans${query}`, undefined, token, extra, method);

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
    for (const path of ["/api/agent/propose-budget", "/api/agent/propose-goal"]) {
      expect(json(await post(path))).toEqual({ status: "waiting for the user's approval", proposalId: expect.any(String) });
    }
  });

  it("reports the plans to the agent", async () => {
    const report = json(await getPlans());
    expect(report.month).toBe("2026-02");
    expect(report.waiting.budgets).toEqual([{ category: "dining", monthlyLimit: "$450.00" }]);
  });

  it("approves a budget and returns the overview", async () => {
    const overview = json(await post("/api/budgets/approve"));
    expect(overview.budgets).toEqual([{ category: "dining", limitCents: 50000, spentCents: 0 }]);
    expect(overview.budgetProposals).toEqual([]);
    expect(overview.ruleProposals).toHaveLength(1);
  });

  it("approves a goal, rejects and removes", async () => {
    expect(json(await post("/api/goals/approve")).goals).toContainEqual({ name: "Trip", targetCents: 900, targetDate: "2099-01-01" });
    expect(json(await post("/api/plans/reject")).budgetProposals).toEqual([]);
    expect(json(await post("/api/budgets/remove")).budgets).toEqual([]);
    expect(json(await post("/api/goals/remove")).goals.map((g: { name: string }) => g.name)).toEqual(["Trip"]);
  });

  it("refuses ids of the wrong kind with 404 and changes nothing", async () => {
    const before = await snapshot();
    const gone = "That suggestion is no longer waiting.";
    expectError(await post("/api/plans/reject", { id: RULE_ID }), 404, gone);
    expectError(await post("/api/budgets/approve", { id: GOAL_ID, monthlyLimit: "1" }), 404, gone);
    for (const id of [BUDGET_ID, GOAL_ID]) {
      expectError(await send("/api/rules/approve", JSON.stringify({ id }), TOKEN), 404, gone);
      expectError(await send("/api/rules/reject", JSON.stringify({ id }), TOKEN), 404, gone);
    }
    expect(await snapshot()).toEqual(before);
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
    expectError(await post("/api/budgets/approve", { id: BUDGET_ID, monthlyLimit: "-1" }), 400, "Invalid input: monthlyLimit");
    expectError(await post("/api/plans/reject", { id: "../rules" }), 400, "Invalid input: id");
    expectError(await post("/api/agent/propose-budget", { category: "income", monthlyLimit: "1" }), 400, "Invalid input: category");
    expectError(await post("/api/goals/approve", { id: GOAL_ID, targetAmount: "1" }), 400, "Invalid input: targetDate");
  });

  it("guards the plans report the same way", async () => {
    for (const token of [TOKEN, "cc".repeat(32), null]) expectError(await getPlans(token), 401, "Unauthorized");
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }] as Record<string, string>[]) {
      expect((await getPlans(AGENT, extra)).status).toBe(403);
    }
    for (const method of ["POST", "PUT", "DELETE"]) {
      const reply = await getPlans(AGENT, {}, method);
      expect([reply.status, reply.headers.allow]).toEqual([405, "GET, HEAD"]);
    }
    expectError(await getPlans(AGENT, {}, "GET", "?SECRETMARKER=1"), 400, "Invalid input");
    json(await getPlans());
  });

  it.each(POSTS)("$path answers 500 for a damaged file without its contents", async ({ path, body, token, file }) => {
    await writeFile(join(dir, file), "SECRETMARKER");
    const before = await snapshot();
    expectError(await send(path, JSON.stringify(body), token), 500, `${file} is damaged: not valid JSON`);
    expect(await snapshot()).toEqual(before);
  });

  it.each(["budgets.json", "goals.json", `proposals/${GOAL_ID}.json`])("the report answers 500 for a damaged %s", async (file) => {
    await writeFile(join(dir, file), "SECRETMARKER");
    expectError(await getPlans(), 500, `${file} is damaged: not valid JSON`);
    expectError(await send("/api/overview", undefined, TOKEN, {}, "GET"), 500, `${file} is damaged: not valid JSON`);
  });
});
