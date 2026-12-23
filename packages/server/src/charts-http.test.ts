// AC6, AC7 and AC8: the five chart routes, over real HTTP.
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readAgentReport, chartsReport } from "./agent-api.ts";
import { applyChange, CHANGE_PATHS } from "./change-api.ts";
import { startServer, type RunningServer } from "./server.ts";
import { ACCOUNTS_FILE, listChartIds, writeChart, writeDataFile, writeTransactions } from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const LIMIT = 256 * 1024;
const SPEC = { title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12 } as const;
const chart = { ...SPEC, show: ["out" as const] };

const ROUTES = [
  { path: "/api/agent/save-chart", method: "POST", token: AGENT, other: TOKEN, body: SPEC },
  { path: "/api/agent/remove-chart", method: "POST", token: AGENT, other: TOKEN, body: { chartId: ID } },
  { path: "/api/agent/charts", method: "GET", token: AGENT, other: TOKEN, body: undefined },
  { path: "/api/charts/remove", method: "POST", token: TOKEN, other: AGENT, body: { chartId: ID } },
  { path: "/api/revision", method: "GET", token: TOKEN, other: AGENT, body: undefined },
];
const POSTS = ROUTES.filter((r) => r.method === "POST");

let base: string;
let dir: string;
let server: RunningServer;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-chart-http-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
  await writeChart(dir, ID, chart);
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

function send(method: string, path: string, body: unknown, token: string | null, extra: Record<string, string> = {}): Promise<Reply> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...extra };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  const text = body === undefined || typeof body === "string" ? body : JSON.stringify(body);
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", fail);
    req.end(text);
  });
}

function expectError(reply: Reply, status: number, body: string) {
  expect([reply.status, reply.body]).toEqual([status, body]);
}
function json(reply: Reply) {
  expect(reply.status).toBe(200);
  expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
  expect(reply.headers["cache-control"]).toBe("no-store");
  return JSON.parse(reply.body);
}
const get = (path: string, token = TOKEN) => send("GET", path, undefined, token);
const post = (path: string, body: unknown, token = AGENT) => send("POST", path, body, token);
const revision = async (): Promise<number> => json(await get("/api/revision")).revision;

describe("success", () => {
  it("saves for the agent", async () => {
    const reply = json(await post("/api/agent/save-chart", { ...SPEC, title: "New" }));
    expect(reply).toEqual({ chartId: expect.any(String), hasData: true });
    expect(await listChartIds(dir)).toHaveLength(2);
  });

  it("removes for the agent", async () => {
    expect(json(await post("/api/agent/remove-chart", { chartId: ID }))).toEqual({ removed: true });
    expect(await listChartIds(dir)).toEqual([]);
  });

  it("removes for the dashboard and returns the new overview", async () => {
    const before = await revision();
    const overview = json(await post("/api/charts/remove", { chartId: ID }, TOKEN));
    expect(overview.charts).toEqual([]);
    expect(overview.revision).toBe(before + 1);
    expect(await revision()).toBe(before + 1);
  });

  it("lists for the agent, in the overview's order, with text as untrusted", async () => {
    await writeChart(dir, ID2, { ...chart, title: "A first", category: "dining", merchant: "Shop" });
    expect(json(await get("/api/agent/charts", AGENT))).toEqual({
      charts: [
        { id: ID2, type: "bar", show: ["out"], groupBy: "month", months: 12, category: "dining", untrusted: { title: "A first", merchant: "Shop" } },
        { id: ID, type: "bar", show: ["out"], groupBy: "month", months: 12, category: null, untrusted: { title: "Spending", merchant: null } },
      ],
    });
    expect((await chartsReport(dir)).charts.map((c) => c.id)).toEqual([ID2, ID]);
    expect(json(await get("/api/overview")).charts.map((c: { id: string }) => c.id)).toEqual([ID2, ID]);
  });

  it("lists without reading transactions, and refuses query keys", async () => {
    await writeFile(join(dir, "accounts.json"), "damaged");
    expect(json(await get("/api/agent/charts", AGENT)).charts).toHaveLength(1);
    expectError(await get("/api/agent/charts?x=1", AGENT), 400, "Invalid input");
    expect(await readAgentReport(dir, "charts", "")).toMatchObject({ status: 200 });
  });

  it("gives the revision even when data is damaged", async () => {
    await writeFile(join(dir, "accounts.json"), "damaged");
    await writeFile(join(dir, "charts", `${ID}.json`), "damaged");
    expect(json(await get("/api/revision"))).toEqual({ revision: expect.any(Number) });
  });

  it.each<[string, string, unknown, string]>([
    ["a label", "/api/label", { transactionId: "t1", category: "fees" }, TOKEN],
    ["a rule suggestion", "/api/agent/propose-rule", { merchant: "Shop", category: "fees" }, AGENT],
    ["a category", "/api/categories/add", { name: "Kids" }, TOKEN],
    ["a chart", "/api/agent/save-chart", { ...SPEC, title: "New" }, AGENT],
  ])("raises the revision after %s", async (_name, path, body, token) => {
    const before = await revision();
    const reply = json(await post(path, body, token));
    expect(await revision()).toBe(before + 1);
    if (token === TOKEN) expect(reply.revision).toBe(before + 1);
  });
});

describe("refusals", () => {
  it.each(ROUTES)("$path refuses a missing token and the other side's", async ({ method, path, body, other }) => {
    for (const token of [null, other]) {
      const reply = await send(method, path, body, token);
      expectError(reply, 401, "Unauthorized");
      expect(reply.headers["cache-control"]).toBe("no-store");
    }
    expect(await listChartIds(dir)).toEqual([ID]);
  });

  it.each(ROUTES)("$path refuses a wrong Host or Origin", async ({ method, path, body, token }) => {
    for (const extra of [{ Host: "evil.com" }, { Origin: "http://evil.com" }] as Record<string, string>[]) {
      expectError(await send(method, path, body, token, extra), 403, "Forbidden");
    }
    expect(await listChartIds(dir)).toEqual([ID]);
  });

  it.each(ROUTES)("$path refuses the wrong method", async ({ method, path, token }) => {
    const reply = await send(method === "POST" ? "GET" : "POST", path, undefined, token);
    expectError(reply, 405, "Method not allowed");
    expect(reply.headers.allow).toBe(method === "POST" ? "POST" : "GET, HEAD");
  });

  it.each(POSTS)("$path refuses bad input without repeating it", async ({ path, token }) => {
    for (const body of ["SECRETMARKER", { SECRETMARKER: 1 }, { chartId: "../SECRETMARKER" }, { ...SPEC, title: "x\nSECRETMARKER" }]) {
      const reply = await post(path, body, token);
      expect(reply.status).toBe(400);
      expect(reply.body).toMatch(/^Invalid input/);
      expect(reply.body).not.toContain("SECRETMARKER");
      expect(reply.headers["cache-control"]).toBe("no-store");
    }
    expect(await listChartIds(dir)).toEqual([ID]);
  });

  it.each(POSTS)("$path refuses a body that is too large", async ({ path, token }) => {
    expectError(await post(path, " ".repeat(LIMIT + 1), token), 413, "Request too large");
  });

  it("gives a ChangeError its status and message", async () => {
    expectError(await post("/api/agent/remove-chart", { chartId: ID2 }), 400, "That chart no longer exists.");
    expectError(await post("/api/charts/remove", { chartId: ID2 }, TOKEN), 400, "That chart no longer exists.");
    expectError(await post("/api/agent/save-chart", { ...SPEC, chartId: ID2 }), 400, "That chart no longer exists.");
  });

  it("names a damaged chart file but not its contents", async () => {
    await mkdir(join(dir, "charts"), { recursive: true });
    await writeFile(join(dir, "charts", `${ID2}.json`), '{"SECRETMARKER":1}');
    for (const reply of [await get("/api/overview"), await get("/api/agent/charts", AGENT)]) {
      expect(reply.status).toBe(500);
      expect(reply.body).toContain(`charts/${ID2}.json is damaged`);
      expect(reply.body).not.toContain("SECRETMARKER");
    }
  });

  it("keeps the new paths in CHANGE_PATHS and dispatches them", async () => {
    for (const { path } of POSTS) expect(CHANGE_PATHS.has(path)).toBe(true);
    expect(await applyChange(dir, "/api/agent/remove-chart", JSON.stringify({ chartId: ID }))).toEqual({ status: 200, body: '{"removed":true}' });
    expect((await readdir(join(dir, "charts")))).toEqual([]);
  });
});
