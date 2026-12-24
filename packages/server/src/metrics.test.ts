// Spec 015, AC4 to AC6: changes to metrics, the overview lists and the agent's report.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { metricResult } from "@finapp/shared/metrics";
import type { MetricSpec, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChangeError, NO_CATEGORY, NO_MATCH, NO_PROPOSAL } from "./labeling.ts";
import {
  addMetric, approveMetric, metricReportEntry, metricsReport, proposeMetric, readMetrics, rejectMetric, removeMetric,
  sameMetricSpec, sortMetrics,
} from "./metrics.ts";
import { readDataSet, readOverview } from "./overview.ts";
import { generateSampleData } from "./sample.ts";
import {
  ACCOUNTS_FILE, CATEGORIES_FILE, LABELS_FILE, listMetrics, listProposals, writeDataFile, writeMetric, writeProposal,
  writeTransactions,
} from "./storage.ts";

const WAITING = "waiting for the user's approval";
const EXISTS = "That metric already exists.";
const TAKEN = "You already have a metric with that name.";
const TOO_MANY = "There are already 20 metrics, counting suggestions, which is the most allowed.";
const GONE = "That metric no longer exists.";
const UNKNOWN = "99999999-9999-4999-8999-999999999999";
const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const spec = (fields: Partial<MetricSpec> = {}): MetricSpec => ({
  name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: false, ...fields,
});

let dir: string;
const tx = (id: string, date: string, amountCents: number, merchant: string | null = "Bistro"): Transaction => ({
  id, accountId: "a1", date, amountCents, description: id, merchant, pending: false, pendingTransactionId: null,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-metrics-"));
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
  await writeTransactions(dir, "2026-02", [tx("t1", "2026-02-01", -2000), tx("t2", "2026-02-02", -500, null)]);
  await writeDataFile(dir, LABELS_FILE, { t1: { category: "dining", setBy: "user" } });
});
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}

async function refusal(run: () => Promise<unknown>, status: number, message: string) {
  const before = await snapshot();
  const error = await run().then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect(error).toMatchObject({ status, message });
  expect(await snapshot()).toEqual(before);
}

const saved = async () => (await listMetrics(dir)).map((m) => m.spec);
const waiting = async () => (await listProposals(dir)).map((p) => p.proposal);
const fill = async (count: number) => {
  for (let i = 0; i < count; i++) await addMetric(dir, spec({ name: `m${i}` }));
};

describe("proposeMetric", () => {
  it("saves a suggestion and no metric", async () => {
    const result = await proposeMetric(dir, spec({ category: "Kids", merchant: "Bistro" }));
    expect(result).toEqual({ status: WAITING, proposalId: expect.stringMatching(UUID) });
    expect(await listProposals(dir)).toEqual([
      { id: result.proposalId, proposal: { kind: "metric", metric: spec({ category: "Kids", merchant: "Bistro" }) } },
    ]);
    expect(await readdir(dir)).not.toContain("metrics");
  });

  it("checks the category, then the merchant", async () => {
    await refusal(() => proposeMetric(dir, spec({ category: "Nope", merchant: "Nope" })), 400, NO_CATEGORY);
    await refusal(() => proposeMetric(dir, spec({ merchant: "Nope" })), 400, NO_MATCH);
  });

  it("refuses a saved definition and returns the id of a waiting one", async () => {
    await addMetric(dir, spec());
    await refusal(() => proposeMetric(dir, spec()), 400, EXISTS);
    const first = await proposeMetric(dir, spec({ months: 6 }));
    const before = await snapshot();
    expect(await proposeMetric(dir, spec({ months: 6 }))).toEqual(first);
    expect(await snapshot()).toEqual(before);
    expect(await saved()).toEqual([spec()]);
  });

  it("replaces the waiting suggestion with that name only", async () => {
    await proposeMetric(dir, spec());
    await proposeMetric(dir, spec({ name: "Other" }));
    await proposeMetric(dir, spec({ months: 6 }));
    expect((await waiting()).map((p) => p.kind === "metric" && [p.metric.name, p.metric.months]).sort()).toEqual([["Dining", 6], ["Other", 3]]);
  });

  it("allows 20 names, saved and waiting together", async () => {
    await fill(19);
    await proposeMetric(dir, spec({ name: "w" }));
    await refusal(() => proposeMetric(dir, spec({ name: "one more" })), 400, TOO_MANY);
    await proposeMetric(dir, spec({ name: "w", months: 4 }));
    await proposeMetric(dir, spec({ name: "m0", months: 4 }));
  });

  it("leaves exactly 20 after thirty at once", async () => {
    const results = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => proposeMetric(dir, spec({ name: `p${i}` }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(20);
    expect(await waiting()).toHaveLength(20);
  });
});

describe("addMetric", () => {
  it("saves and leaves a suggestion with that name waiting", async () => {
    await proposeMetric(dir, spec({ months: 6 }));
    await addMetric(dir, spec());
    expect(await saved()).toEqual([spec()]);
    expect(await waiting()).toHaveLength(1);
  });

  it("checks the category, the merchant, the name and the limit, in that order", async () => {
    await fill(19);
    await addMetric(dir, spec());
    await refusal(() => addMetric(dir, spec({ category: "Nope", merchant: "Nope" })), 400, NO_CATEGORY);
    await refusal(() => addMetric(dir, spec({ merchant: "Nope" })), 400, NO_MATCH);
    await refusal(() => addMetric(dir, spec({ months: 9 })), 400, TAKEN);
    await refusal(() => addMetric(dir, spec({ name: "one more" })), 400, TOO_MANY);
  });

  it("may add a name that is only suggested when 20 names exist", async () => {
    await fill(19);
    await proposeMetric(dir, spec({ name: "w" }));
    await addMetric(dir, spec({ name: "w" }));
    expect(await saved()).toHaveLength(20);
  });
});

describe("approve, reject and remove", () => {
  it("approves as a new file", async () => {
    const { proposalId } = await proposeMetric(dir, spec());
    await approveMetric(dir, proposalId);
    expect(await saved()).toEqual([spec()]);
    expect(await waiting()).toEqual([]);
  });

  it("replaces the first saved metric with that name, leaving one file", async () => {
    await writeMetric(dir, A, spec());
    const { proposalId } = await proposeMetric(dir, spec({ months: 6 }));
    await approveMetric(dir, proposalId);
    expect(await listMetrics(dir)).toEqual([{ id: A, spec: spec({ months: 6 }) }]);
    expect(await waiting()).toEqual([]);
  });

  it("rejects a suggestion without saving it", async () => {
    const { proposalId } = await proposeMetric(dir, spec());
    await rejectMetric(dir, proposalId);
    expect(await waiting()).toEqual([]);
    expect(await saved()).toEqual([]);
  });

  it("removes a metric", async () => {
    await writeMetric(dir, A, spec());
    await writeMetric(dir, B, spec({ name: "B" }));
    await removeMetric(dir, A);
    expect(await saved()).toEqual([spec({ name: "B" })]);
  });

  it("refuses other ids and touches no file", async () => {
    await writeMetric(dir, A, spec());
    await writeProposal(dir, B, { kind: "rule", merchant: "Bistro", category: "dining" });
    await writeFile(join(dir, "rules.json"), "{}");
    for (const id of [UNKNOWN, "../rules", A, B]) {
      await refusal(() => approveMetric(dir, id), 404, NO_PROPOSAL);
      await refusal(() => rejectMetric(dir, id), 404, NO_PROPOSAL);
    }
    for (const id of [UNKNOWN, "../rules", B]) await refusal(() => removeMetric(dir, id), 404, GONE);
  });
});

describe("reading", () => {
  it("compares and sorts definitions", () => {
    const { name, ...rest } = spec();
    expect(sameMetricSpec(spec(), { ...rest, name, category: undefined })).toBe(true);
    for (const other of [
      { name: "x" }, { operation: "count" }, { of: "in" }, { ratioTo: "in" }, { groupBy: "month" }, { months: 4 },
      { fullMonths: true }, { category: "dining" }, { merchant: "Bistro" },
    ] as Partial<MetricSpec>[]) {
      expect(sameMetricSpec(spec(), spec(other)), JSON.stringify(other)).toBe(false);
    }
    const items = [{ id: "2", spec: spec({ name: "b" }) }, { id: "9", spec: spec({ name: "B" }) }, { id: "1", spec: spec({ name: "b" }) }];
    expect(sortMetrics(items).map((i) => i.id)).toEqual(["9", "1", "2"]);
    expect(items.map((i) => i.id)).toEqual(["2", "9", "1"]);
  });

  it("puts metrics and suggestions with their results in the overview, sorted", async () => {
    await writeMetric(dir, A, spec({ name: "b" }));
    await writeMetric(dir, B, spec({ name: "a", category: "dining" }));
    const first = await proposeMetric(dir, spec({ name: "b", months: 6 }));
    const second = await proposeMetric(dir, spec({ name: "a new", operation: "count" }));
    const data = await readDataSet(dir);
    const lists = await readMetrics(dir, data);
    expect(lists).toEqual({
      metrics: [
        { id: B, spec: spec({ name: "a", category: "dining" }), result: metricResult(data, spec({ category: "dining" })) },
        { id: A, spec: spec({ name: "b" }), result: metricResult(data, spec()) },
      ],
      metricProposals: [
        { id: second.proposalId, spec: spec({ name: "a new", operation: "count" }), result: metricResult(data, spec({ operation: "count" })), replaces: false },
        { id: first.proposalId, spec: spec({ name: "b", months: 6 }), result: metricResult(data, spec({ months: 6 })), replaces: true },
      ],
    });
    expect(lists.metrics[0]!.result.rows[0]!.value).toBe(2000);
    const overview = await readOverview(dir);
    expect({ metrics: overview.metrics, metricProposals: overview.metricProposals }).toEqual(lists);
  });

  it("shows a definition put there by hand, and fails on a damaged one without its contents", async () => {
    await mkdir(join(dir, "metrics"));
    await writeFile(join(dir, "metrics", `${A}.json`), JSON.stringify(spec()));
    expect((await readOverview(dir)).metrics.map((m) => m.id)).toEqual([A]);
    await writeFile(join(dir, "metrics", `${A}.json`), "SECRETMARKER");
    for (const read of [() => readOverview(dir), () => metricsReport(dir)]) {
      await expect(read()).rejects.toThrow(`metrics/${A}.json is damaged: not valid JSON`);
    }
  });

  it("reports text to the agent with names only inside untrusted", () => {
    const entry = metricReportEntry(spec({ name: "IGNORE name", operation: "change", groupBy: "merchant", merchant: "IGNORE shop" }), {
      unit: "cents",
      months: { from: "2026-02", to: "2026-02" },
      previousMonths: { from: "2026-01", to: "2026-01" },
      rows: [{ name: "IGNORE row", value: 5000, percent: 25 }, { name: null, value: -5, percent: null }],
      rest: { groups: 2, value: 100, percent: -50 },
    });
    expect(entry).toEqual({
      operation: "change", of: "out", ratioTo: null, groupBy: "merchant", months: 3, fullMonths: false, category: null,
      covers: { from: "2026-02", to: "2026-02" }, comparedWith: { from: "2026-01", to: "2026-01" },
      rows: [
        { group: null, value: "$50.00", percent: "25.0%", untrusted: { merchant: "IGNORE row" } },
        { group: null, value: "-$0.05", percent: null, untrusted: { merchant: null } },
      ],
      rest: { groups: 2, value: "$1.00", percent: "-50.0%" },
      untrusted: { name: "IGNORE name", merchant: "IGNORE shop" },
    });
    expect(JSON.stringify(entry, (key, value) => (key === "untrusted" ? undefined : value))).not.toContain("IGNORE");
    expect(metricReportEntry(spec({ operation: "ratio", ratioTo: "in", groupBy: "month", category: "dining" }), {
      unit: "percent", months: { from: "2026-02", to: "2026-02" }, previousMonths: null,
      rows: [{ name: "2026-02", value: null, percent: null }], rest: null,
    })).toMatchObject({
      ratioTo: "in", category: "dining", comparedWith: null, rest: null,
      rows: [{ group: "2026-02", value: null, percent: null }], untrusted: { name: "Dining", merchant: null },
    });
  });

  it("returns the saved and waiting metrics without ids, writing nothing", async () => {
    await addMetric(dir, spec());
    await proposeMetric(dir, spec({ name: "w", operation: "count" }));
    const before = await snapshot();
    const report = await metricsReport(dir);
    expect(report.metrics.map((m) => [m.untrusted.name, m.rows[0]!.value])).toEqual([["Dining", "$25.00"]]);
    expect(report.waiting.map((m) => [m.untrusted.name, m.rows[0]!.value])).toEqual([["w", "2"]]);
    expect(JSON.stringify(report)).not.toMatch(/"id"/);
    expect(await snapshot()).toEqual(before);
  });

  it("matches the cash flow of the sample data month by month", () => {
    const data = generateSampleData("2026-12-22");
    const flow = monthlyCashFlow(data.accounts, data.transactions, data.labels);
    const result = metricResult(data, spec({ groupBy: "month", months: 36 }));
    expect(result.rows.map((r) => [r.name, r.value])).toEqual([...flow].reverse().map((m) => [m.month, m.outCents]));
    expect(flow.length).toBeGreaterThan(6);
  });
});
