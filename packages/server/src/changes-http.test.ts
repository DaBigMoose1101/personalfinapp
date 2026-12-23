// AC8: the six POST routes, over real HTTP.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeRuleProposal, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const ID = "11111111-1111-4111-8111-111111111111";
const LIMIT = 256 * 1024;

const ROUTES = [
  { path: "/api/agent/label-transactions", token: AGENT, other: TOKEN, body: { labels: [{ transactionId: "t1", category: "fees" }] } },
  { path: "/api/agent/propose-rule", token: AGENT, other: TOKEN, body: { merchant: "Shop", category: "fees" } },
  { path: "/api/label", token: TOKEN, other: AGENT, body: { transactionId: "t1", category: "fees" } },
  { path: "/api/categories/add", token: TOKEN, other: AGENT, body: { name: "Kids" } },
  { path: "/api/rules/approve", token: TOKEN, other: AGENT, body: { id: ID } },
  { path: "/api/rules/reject", token: TOKEN, other: AGENT, body: { id: ID } },
  { path: "/api/rules/remove", token: TOKEN, other: AGENT, body: { merchant: "Old" } },
];
const route = (path: string) => ROUTES.find((r) => r.path === path)!;

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-changes-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  await writeFile(join(dir, "rules.json"), '{"Old":"dining"}\n');
  await writeRuleProposal(dir, ID, { kind: "rule", merchant: "Shop", category: "shopping" });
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
const post = (path: string, body: unknown, token = route(path).token) => send(path, JSON.stringify(body), token);

/** Every file's name and text, to show that a refusal wrote nothing. */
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
  expect(reply.status).toBe(200);
  expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
  expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  return JSON.parse(reply.body);
}

describe("success", () => {
  it("labels for the agent", async () => {
    const { path, body } = route("/api/agent/label-transactions");
    expect(json(await post(path, body))).toEqual({ labeled: 1, keptUserChoice: [], unknownIds: [] });
  });

  it("proposes for the agent", async () => {
    const { path, body } = route("/api/agent/propose-rule");
    expect(json(await post(path, body))).toMatchObject({ matchingTransactions: 1 });
  });

  it("labels for the user and returns the new overview", async () => {
    const overview = json(await post("/api/label", route("/api/label").body));
    expect(overview.transactions[0].category).toBe("fees");
    expect(overview.ruleProposals).toHaveLength(1);
  });

  it("creates a category for the user", async () => {
    expect(json(await post("/api/categories/add", { name: "Kids" })).categories).toEqual(["Kids"]);
    expectError(await post("/api/categories/add", { name: "Kids" }), 400, "You already have that category.");
  });

  it("gives the agent the categories and the user's choices", async () => {
    await post("/api/categories/add", { name: "Kids" });
    await post("/api/label", { transactionId: "t1", category: "Kids" });
    const get = (path: string, token: string) => send(path, undefined, token, {}, "GET");
    const report = json(await get("/api/agent/categories?merchant=Shop", AGENT));
    expect(report.yours).toEqual(["Kids"]);
    expect(report.merchants).toEqual([
      // The rule "Old" has no transaction and is filtered out by the merchant.
      { use: "Kids", conflicting: false, rule: null, yourChoices: [{ category: "Kids", count: 1 }], untrusted: { merchant: "Shop" } },
    ]);
    expectError(await get("/api/agent/categories", TOKEN), 401, "Unauthorized");
    expectError(await get("/api/agent/categories?other=1", AGENT), 400, "Invalid input");
  });

  it("approves", async () => {
    const overview = json(await post("/api/rules/approve", { id: ID }));
    expect(overview.ruleProposals).toEqual([]);
    expect(overview.transactions[0].category).toBe("shopping");
    expect(overview.rules.map((r: { merchant: string }) => r.merchant)).toEqual(["Old", "Shop"]);
  });

  it("rejects", async () => {
    const overview = json(await post("/api/rules/reject", { id: ID }));
    expect(overview.ruleProposals).toEqual([]);
    expect(overview.rules).toHaveLength(1);
  });

  it("removes", async () => {
    expect(json(await post("/api/rules/remove", { merchant: "Old" })).rules).toEqual([]);
  });

  it("gives a ChangeError its status and message", async () => {
    expectError(await post("/api/rules/remove", { merchant: "Nobody" }), 404, "That rule no longer exists.");
    expectError(await post("/api/agent/propose-rule", { merchant: "No", category: "fees" }), 400,
      "No transaction has that merchant. Copy it exactly from list_transactions.");
  });
});

describe("refusals", () => {
  it.each(ROUTES)("$path refuses a wrong or missing token", async ({ path, body, other }) => {
    const before = await snapshot();
    for (const token of [other, "cc".repeat(32), null]) {
      expectError(await send(path, JSON.stringify(body), token), 401, "Unauthorized");
    }
    expect(await snapshot()).toEqual(before);
  });

  it.each(ROUTES)("$path refuses a wrong Host or Origin", async ({ path, body, token }) => {
    const before = await snapshot();
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }, { Origin: "null" }] as Record<string, string>[]) {
      const reply = await send(path, JSON.stringify(body), token, extra);
      expect([reply.status, reply.body]).toEqual([403, "Forbidden"]);
    }
    expect(await snapshot()).toEqual(before);
  });

  it.each(ROUTES)("$path allows only POST", async ({ path, token }) => {
    for (const method of ["GET", "PUT", "DELETE", "OPTIONS"]) {
      const reply = await send(path, undefined, token, {}, method);
      expect([reply.status, reply.body, reply.headers.allow]).toEqual([405, "Method not allowed", "POST"]);
    }
  });

  it.each(ROUTES)("$path refuses bad JSON and bad input without echoing it", async ({ path, token }) => {
    const before = await snapshot();
    for (const text of ["", "{nope", "SECRETMARKER"]) {
      expectError(await send(path, text, token), 400, "Invalid input");
    }
    for (const value of [{ SECRETMARKER: 1 }, "SECRETMARKER", null, []]) {
      const reply = await send(path, JSON.stringify(value), token);
      expect(reply.status).toBe(400);
      expect(reply.body).toMatch(/^Invalid input(: [a-zA-Z0-9.]+)?$/);
      expect(reply.body).not.toContain("SECRETMARKER");
    }
    expect(await snapshot()).toEqual(before);
  });

  it("names the field that failed", async () => {
    expectError(await post("/api/label", { transactionId: "t1", category: " SECRETMARKER" }), 400, "Invalid input: category");
    expectError(await post("/api/rules/approve", { id: "../rules" }), 400, "Invalid input: id");
    const item = { transactionId: "t1", category: "fees" };
    for (const labels of [[], Array.from({ length: 101 }, (_, i) => ({ ...item, transactionId: `t${i}` })), [item, item]]) {
      const before = await snapshot();
      expectError(await post("/api/agent/label-transactions", { labels }), 400, "Invalid input: labels");
      expect(await snapshot()).toEqual(before);
    }
  });

  it.each(ROUTES)("$path refuses a body over 256 KiB", async ({ path, token }) => {
    const before = await snapshot();
    expectError(await send(path, Buffer.alloc(LIMIT + 1, "x"), token), 413, "Request too large");
    expect(await snapshot()).toEqual(before);
  });

  it("takes a body of exactly 256 KiB", async () => {
    const text = JSON.stringify(route("/api/label").body).padEnd(LIMIT, " ");
    expect((await send("/api/label", text, TOKEN)).status).toBe(200);
  });

  it("answers 413 before the whole body has arrived", async () => {
    const reply = await new Promise<number>((done, fail) => {
      const req = request({ host: "127.0.0.1", port: server.port, path: "/api/label", method: "POST", agent: false,
        headers: { Authorization: `Bearer ${TOKEN}` } }, (res) => {
        done(res.statusCode ?? 0);
        req.destroy();
      });
      req.on("error", fail);
      req.write(Buffer.alloc(LIMIT + 1, "x"));
    });
    expect(reply).toBe(413);
  });

  it.each(ROUTES)("$path answers 500 for damaged data without its contents", async ({ path, body, token }) => {
    await writeFile(join(dir, "accounts.json"), '[{"id":"SECRETMARKER"}]');
    await writeFile(join(dir, "labels.json"), '{"SECRETMARKER":1}');
    await writeFile(join(dir, "rules.json"), "SECRETMARKER");
    await writeFile(join(dir, "proposals", `${ID}.json`), "SECRETMARKER");
    const reply = await send(path, JSON.stringify(body), token);
    expect(reply.status).toBe(500);
    expect(reply.body).toMatch(/is damaged/);
    expect(reply.body).not.toContain("SECRETMARKER");
    expect(reply.headers["cache-control"]).toBe("no-store");
  });

  it.each(["/api/categories/add", "/api/label", "/api/agent/label-transactions", "/api/agent/propose-rule"])(
    "%s answers 500 for a damaged categories.json and writes nothing", async (path) => {
      await writeFile(join(dir, "categories.json"), '["SECRETMARKER",]');
      const before = await snapshot();
      const { body, token } = route(path);
      expectError(await send(path, JSON.stringify(body), token), 500, "categories.json is damaged: not valid JSON");
      expect(await snapshot()).toEqual(before);
    });

  it("answers a bare 500 for any other failure", async () => {
    await mkdir(join(dir, "labels.json"));
    expectError(await post("/api/label", route("/api/label").body), 500, "Internal error");
  });

  it("still refuses POST everywhere else", async () => {
    for (const path of ["/", "/api/overview", "/api/agent/accounts", "/api/rules", "/api/label/"]) {
      const reply = await send(path, "{}", TOKEN);
      expect([reply.status, reply.headers.allow]).toEqual([405, "GET, HEAD"]);
    }
  });

  it("answers 404 without an api", async () => {
    await server.close();
    server = await startServer({ port: 0, webRoot: base });
    expectError(await send("/api/label", "{}", TOKEN), 404, "Not found");
  });
});
