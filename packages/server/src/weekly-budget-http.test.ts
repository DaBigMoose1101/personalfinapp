// Spec 024, AC9 and AC10: the week in the overview and in the agent's spending limit report.
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readAgentReport } from "./agent-api.ts";
import { setUserLabel } from "./labeling.ts";
import { readOverview } from "./overview.ts";
import { localDate } from "./sample.ts";
import { startServer } from "./server.ts";
import { ACCOUNTS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const TODAY = "2026-02-25";
const AGENT = "b2".repeat(32);
let base: string;
let dir: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-week-"));
  dir = join(base, "sample");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500000, creditLimitCents: null },
  ]);
  const tx = (id: string, date: string, amountCents: number, merchant: string) =>
    ({ id, accountId: "a1", date, amountCents, description: merchant, merchant, pending: false, pendingTransactionId: null });
  await writeTransactions(dir, "2026-01", [tx("p1", "2026-01-09", 200000, "Employer"), tx("p2", "2026-01-23", 200000, "Employer")]);
  await writeTransactions(dir, "2026-02", [
    tx("p3", "2026-02-06", 200000, "Employer"), tx("p4", "2026-02-20", 200000, "Employer"), tx("c1", "2026-02-24", -500, "Cafe"),
  ]);
});
afterEach(() => rm(base, { recursive: true, force: true }));

const snapshot = async () => {
  const entries = await readdir(base, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
};

describe("readOverview (AC9)", () => {
  it("has the week for the given day, recomputed after a label change", async () => {
    expect((await readOverview(dir, TODAY)).weeklyBudget).toEqual({
      month: "2026-02", firstDate: "2026-02-23", lastDate: "2026-02-28", newestDate: "2026-02-24", spentCents: 500,
      budget: { leftAtStartCents: 400000, daysLeft: 6, days: 6, budgetCents: 399996, remainingCents: 399496, shortfallCents: 0 },
    });
    for (const transactionId of ["p1", "p2", "p3", "p4"]) await setUserLabel(dir, { transactionId, category: "transfer" });
    expect((await readOverview(dir, TODAY)).weeklyBudget).toMatchObject({ budget: null, spentCents: 500 });
  });

  it("uses the computer's date by default", async () => {
    const before = localDate(new Date());
    const { weeklyBudget } = await readOverview(dir);
    expect([before.slice(0, 7), localDate(new Date()).slice(0, 7)]).toContain(weeklyBudget.month);
  });
});

describe("the agent's spending limit report (AC10)", () => {
  it("adds the week with the overview's amounts, and writes nothing", async () => {
    const before = await snapshot();
    const reply = await readAgentReport(dir, "spending-limit", "", TODAY);
    expect(reply.status).toBe(200);
    const report = JSON.parse(reply.body);
    expect(Object.keys(report)).toEqual(["asOf", "limit", "week"]);
    expect(report.asOf).toBe("2026-02-24");
    expect(report.limit.income).toBe("$4,000.00");
    expect(report.week).toEqual({
      month: "2026-02", firstDate: "2026-02-23", lastDate: "2026-02-28", newestDate: "2026-02-24", spent: "$5.00",
      budget: { leftAtStart: "$4,000.00", daysLeft: 6, days: 6, amount: "$3,999.96", remaining: "$3,994.96", shortfall: "$0.00" },
    });
    expect(await snapshot()).toEqual(before);
  });

  it("gives the week over HTTP to the agent's token only", async () => {
    await writeFile(join(base, "index.html"), "<title>page</title>");
    const server = await startServer({ port: 0, webRoot: base, api: { token: "0f".repeat(32), agentToken: AGENT, dir } });
    try {
      const url = `http://127.0.0.1:${server.port}/api/agent/spending-limit`;
      expect((await fetch(url)).status).toBe(401);
      const reply = await fetch(url, { headers: { Authorization: `Bearer ${AGENT}` } });
      expect(reply.status).toBe(200);
      expect((await reply.json()).week.newestDate).toBe("2026-02-24");
    } finally {
      await server.close();
    }
  });
});
