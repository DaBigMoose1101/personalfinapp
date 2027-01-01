// 025 AC3 and AC4: the dashboard's save route, and the preview computing what the server does.
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chartData, chartDataSet } from "@finapp/shared/charts";
import type { Overview } from "@finapp/shared/overview";
import type { ChartSpec } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CHANGE_PATHS } from "./change-api.ts";
import { readOverview } from "./overview.ts";
import { startServer, type RunningServer } from "./server.ts";
import {
  ACCOUNTS_FILE, CATEGORIES_FILE, LABELS_FILE, listChartIds, listCharts, RECEIPTS_FILE, RULES_FILE,
  writeChart, writeDataFile, writeTransactions,
} from "./storage.ts";

const TOKEN = "0f".repeat(32);
const AGENT = "b2".repeat(32);
const ID = "11111111-1111-4111-8111-111111111111";
const NOBODY = "99999999-9999-4999-8999-999999999999";
const RECEIPT = "33333333-3333-4333-8333-333333333333";
const SPEC: ChartSpec = { title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12 };

let base: string;
let dir: string;
let server: RunningServer;

const tx = (id: string, date: string, amountCents: number, merchant: string) => ({
  id, accountId: "a1", date, amountCents, description: merchant.toUpperCase(), merchant, pending: false, pendingTransactionId: null,
});

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-chart-save-"));
  dir = join(base, "sample");
  await writeFile(join(base, "index.html"), "<title>page</title>");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-01", [tx("t1", "2026-01-05", -1500, "Cafe"), tx("t2", "2026-01-09", 90000, "Employer")]);
  await writeTransactions(dir, "2026-02", [tx("t3", "2026-02-05", -2500, "Cafe"), tx("t4", "2026-02-07", -700, "Grocer")]);
  await writeDataFile(dir, LABELS_FILE, { t4: { category: "groceries", setBy: "agent" } });
  await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
  await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
  await writeDataFile(dir, RECEIPTS_FILE, [{
    id: RECEIPT, inboxId: "in1", messageId: "<m1@x>", sender: "shop@x.test", subject: "Receipt", receivedAt: "2026-02-10T10:00:00.000Z",
    merchant: "Bakery", amountCents: 999, date: "2026-02-10", category: "dining", mentionsRefund: false, status: "approved",
  }] as never);
  await writeChart(dir, ID, SPEC);
  server = await startServer({ port: 0, webRoot: base, api: { token: TOKEN, agentToken: AGENT, dir } });
});
afterEach(async () => {
  await server.close();
  await rm(base, { recursive: true, force: true });
});

function send(path: string, body: unknown, token: string | null, method = "POST"): Promise<{ status: number; body: string }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port: server.port, path, method, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => done({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", fail);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}
const revision = async (): Promise<number> => JSON.parse((await send("/api/revision", undefined, TOKEN, "GET")).body).revision;
const save = (body: unknown, token: string | null = TOKEN) => send("/api/charts/save", body, token);

describe("chart-data-set against the server (AC3)", () => {
  const specs: [string, ChartSpec][] = [
    ["a month", { title: "M", type: "line", show: ["in", "out", "net"], groupBy: "month", months: 12 }],
    ["a category", { title: "C", type: "bar", show: ["out"], groupBy: "category", months: 12 }],
    ["a merchant", { title: "R", type: "bar", show: ["out"], groupBy: "merchant", months: 12 }],
    ["filtered", { title: "F", type: "bar", show: ["out"], groupBy: "month", months: 1, category: "dining", merchant: "Cafe" }],
  ];

  it.each(specs)("computes %s chart the same from the overview", async (_name, spec) => {
    await writeChart(dir, ID, spec);
    const o = await readOverview(dir);
    expect(o.transactions).toHaveLength(5);
    expect(o.charts[0]!.data.points.length).toBeGreaterThan(0);
    expect(chartData(chartDataSet(o.accounts, o.transactions), spec)).toEqual(o.charts[0]!.data);
  });
});

describe("apply-chart-save (AC4)", () => {
  it("is a change path", () => {
    expect(CHANGE_PATHS.has("/api/charts/save")).toBe(true);
  });

  it("creates a chart and returns the overview one revision on", async () => {
    const before = await revision();
    const reply = await save({ ...SPEC, title: "New", category: "Kids" });
    expect(reply.status).toBe(200);
    const overview = JSON.parse(reply.body) as Overview;
    expect(overview.revision).toBe(before + 1);
    expect(overview.charts.map((c) => c.spec.title)).toEqual(["New", "Spending"]);
    expect(await listChartIds(dir)).toHaveLength(2);
  });

  it("replaces a chart with chartId", async () => {
    const before = await revision();
    const reply = await save({ ...SPEC, title: "Renamed", show: ["net", "in"], chartId: ID });
    expect(reply.status).toBe(200);
    const overview = JSON.parse(reply.body) as Overview;
    expect(overview.revision).toBe(before + 1);
    expect(overview.charts).toHaveLength(1);
    expect(overview.charts[0]!.id).toBe(ID);
    expect(overview.charts[0]!.spec).toEqual({ ...SPEC, title: "Renamed", show: ["net", "in"] });
  });

  it("refuses a missing token and the agent's", async () => {
    for (const token of [null, AGENT, "ff".repeat(32)]) {
      expect((await save({ ...SPEC, title: "New" }, token)).status).toBe(401);
    }
    expect(await listChartIds(dir)).toEqual([ID]);
  });

  it.each<[string, unknown]>([
    ["an unknown id", { ...SPEC, chartId: NOBODY }],
    ["a path as id", { ...SPEC, chartId: "../rules" }],
    ["an unknown category", { ...SPEC, category: "Nope" }],
    ["an unknown merchant", { ...SPEC, merchant: "Nope" }],
    ["a line by category", { ...SPEC, type: "line", groupBy: "category" }],
    ["in by category", { ...SPEC, show: ["in"], groupBy: "category" }],
    ["an extra key", { ...SPEC, extra: 1 }],
    ["a long number in the title", { ...SPEC, title: "card 4111 1111 1111 1111" }],
    ["__proto__ as merchant", { ...SPEC, merchant: "__proto__" }],
    ["no body", null],
  ])("answers 400 to %s and writes nothing", async (_name, body) => {
    const before = await revision();
    const reply = await save(body);
    expect(reply.status).toBe(400);
    expect(reply.body).not.toContain("4111");
    expect(await revision()).toBe(before);
    expect((await listCharts(dir)).map((c) => c.spec)).toEqual([SPEC]);
  });

  it("answers 400 to a 21st chart", async () => {
    for (let i = 0; i < 19; i++) {
      expect((await save({ ...SPEC, title: `N${i}` })).status).toBe(200);
    }
    const reply = await save({ ...SPEC, title: "One too many" });
    expect(reply.status).toBe(400);
    expect(await listChartIds(dir)).toHaveLength(20);
  });
});
