// AC5, AC6 and AC8: saving and removing charts.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SaveChartInput } from "@finapp/shared/agent-inputs";
import type { ChartSpec, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeChart, sameChartSpec, saveChart } from "./charts.ts";
import { ChangeError } from "./labeling.ts";
import { readOverview, sortCharts } from "./overview.ts";
import { currentRevision } from "./queue.ts";
import { ACCOUNTS_FILE, CATEGORIES_FILE, listChartIds, listCharts, RULES_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const NO_CHART = "That chart no longer exists.";
const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
const TOO_MANY = "There are already 20 charts, which is the most allowed. Remove one first.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNKNOWN = "99999999-9999-4999-8999-999999999999";

const SPEC: ChartSpec = { title: "Spending", type: "bar", show: ["out"], groupBy: "month", months: 12 };
const tx = (id: string, merchant: string | null, amountCents: number): Transaction => ({
  id, accountId: "a1", date: "2026-02-01", amountCents, description: id, merchant, pending: false, pendingTransactionId: null,
});

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-charts-"));
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", [tx("t1", "Shop 123456789", -100), tx("t2", "Cafe", -200)]);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const save = (fields: Partial<SaveChartInput> = {}) => saveChart(dir, { ...SPEC, ...fields });

async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}

async function refused(run: () => Promise<unknown>, message: string) {
  const before = await snapshot();
  const error = await run().then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect(error).toMatchObject({ status: 400, message });
  expect(await snapshot()).toEqual(before);
}

describe("sameChartSpec", () => {
  it("compares every field, with a missing filter equal to an undefined one", () => {
    expect(sameChartSpec(SPEC, { ...SPEC, show: ["out"] })).toBe(true);
    expect(sameChartSpec(SPEC, { ...SPEC, category: undefined, merchant: undefined })).toBe(true);
    for (const other of [
      { title: "Other" }, { type: "line" }, { show: ["in"] }, { show: ["out", "in"] }, { groupBy: "category" },
      { months: 11 }, { category: "dining" }, { merchant: "Cafe" },
    ] as Partial<ChartSpec>[]) {
      expect(sameChartSpec(SPEC, { ...SPEC, ...other }), JSON.stringify(other)).toBe(false);
    }
    expect(sameChartSpec({ ...SPEC, show: ["in", "out"] }, { ...SPEC, show: ["out", "in"] })).toBe(false);
  });
});

describe("saveChart", () => {
  it("writes the spec without a chartId under a new id and says it has data", async () => {
    const result = await save();
    expect(result).toEqual({ chartId: expect.stringMatching(UUID), hasData: true });
    expect(await listCharts(dir)).toEqual([{ id: result.chartId, spec: SPEC }]);
  });

  it("says when there is nothing to draw", async () => {
    expect((await save({ category: "dining" })).hasData).toBe(false);
    expect((await save({ show: ["in"] })).hasData).toBe(false);
    expect((await save({ groupBy: "merchant", show: ["in"] })).hasData).toBe(false);
  });

  it("accepts a built-in category, the user's own and a cleaned merchant", async () => {
    await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
    await save({ category: "Kids" });
    await save({ category: "dining" });
    expect((await save({ merchant: "Shop [number]" })).hasData).toBe(true);
    expect(await listChartIds(dir)).toHaveLength(3);
  });

  it("uses the effective labels for hasData", async () => {
    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
    expect((await save({ category: "dining" })).hasData).toBe(true);
  });

  it("returns the existing chart for an identical spec, writing nothing", async () => {
    const first = await save();
    const before = await snapshot();
    expect((await save()).chartId).toBe(first.chartId);
    expect(await snapshot()).toEqual(before);
  });

  it("replaces the chart with a given chartId, even one with a damaged file", async () => {
    const { chartId } = await save();
    expect((await save({ chartId, title: "New" })).chartId).toBe(chartId);
    expect(await listCharts(dir)).toEqual([{ id: chartId, spec: { ...SPEC, title: "New" } }]);
    await writeFile(join(dir, "charts", `${chartId}.json`), "damaged");
    await save({ chartId, title: "Fixed" });
    expect((await listCharts(dir))[0]!.spec.title).toBe("Fixed");
  });

  it("checks the chart id, then the category, then the merchant", async () => {
    await refused(() => save({ chartId: UNKNOWN, category: "Nope", merchant: "Nope" }), NO_CHART);
    await refused(() => save({ category: "Nope", merchant: "Nope" }), NO_CATEGORY);
    await refused(() => save({ merchant: "Nope" }), NO_MATCH);
    await refused(() => save({ merchant: "Shop 123456789" }), NO_MATCH);
    await refused(() => save({ chartId: "../rules" }), NO_CHART);
  });

  it("allows 20 charts, then only replacing and repeating", async () => {
    for (let i = 1; i <= 20; i++) await save({ title: `Chart ${i}` });
    await refused(() => save({ title: "One more" }), TOO_MANY);
    const [first] = await listCharts(dir);
    expect((await save({ title: first!.spec.title })).chartId).toBe(first!.id);
    await save({ chartId: first!.id, title: "Changed" });
    expect(await listChartIds(dir)).toHaveLength(20);
  });

  it("leaves exactly 20 after thirty different saves at once", async () => {
    const results = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => save({ title: `Chart ${i}` })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(20);
    expect(await listChartIds(dir)).toHaveLength(20);
  });

  it.each(["accounts.json", "labels.json", "rules.json", "transactions/2026-02.jsonl"])(
    "writes nothing when %s is damaged, so a failed save saved nothing",
    async (name) => {
      const { chartId } = await save();
      await writeFile(join(dir, name), "{damaged");
      const before = await snapshot();
      await expect(save({ title: "New" })).rejects.toThrow("is damaged");
      await expect(save({ chartId, title: "Replaced" })).rejects.toThrow("is damaged");
      expect(await snapshot()).toEqual(before);
    },
  );

  it("raises the revision", async () => {
    const before = currentRevision();
    await save();
    expect(currentRevision()).toBe(before + 1);
    expect((await readOverview(dir)).revision).toBe(before + 1);
  });
});

describe("removeChart", () => {
  it("removes the chart, even a damaged one, and raises the revision", async () => {
    const { chartId } = await save();
    await writeFile(join(dir, "charts", `${chartId}.json`), "damaged");
    const before = currentRevision();
    await removeChart(dir, chartId);
    expect(await listChartIds(dir)).toEqual([]);
    expect(currentRevision()).toBe(before + 1);
  });

  it.each([UNKNOWN, "../rules", "..", "", "../accounts"])("refuses %j and touches nothing", async (id) => {
    await writeDataFile(dir, RULES_FILE, {});
    await refused(() => removeChart(dir, id), NO_CHART);
  });
});

describe("charts in the overview", () => {
  const A = "11111111-1111-4111-8111-111111111111";
  const B = "22222222-2222-4222-8222-222222222222";

  it("sorts by title, then id, with plain order, without changing the input", () => {
    const list = [
      { id: B, spec: { ...SPEC, title: "a" } },
      { id: B, spec: { ...SPEC, title: "B" } },
      { id: A, spec: { ...SPEC, title: "a" } },
    ];
    const copy = [...list];
    expect(sortCharts(list).map((c) => [c.spec.title, c.id])).toEqual([["B", B], ["a", A], ["a", B]]);
    expect(list).toEqual(copy);
  });

  it("gives each chart its spec and numbers from the effective labels", async () => {
    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
    const two = await save({ title: "b", groupBy: "category" });
    const one = await save({ title: "a", category: "dining", months: 1 });
    expect((await readOverview(dir)).charts).toEqual([
      {
        id: one.chartId,
        spec: { ...SPEC, title: "a", category: "dining", months: 1 },
        data: { months: { from: "2026-02", to: "2026-02" }, points: [{ name: "2026-02", cents: [200] }], rest: null },
      },
      {
        id: two.chartId,
        spec: { ...SPEC, title: "b", groupBy: "category" },
        data: {
          months: { from: "2026-02", to: "2026-02" },
          points: [{ name: "dining", cents: [200] }, { name: null, cents: [100] }],
          rest: null,
        },
      },
    ]);
  });

  it("fails on a damaged chart file", async () => {
    await mkdir(join(dir, "charts"), { recursive: true });
    await writeFile(join(dir, "charts", `${A}.json`), "damaged");
    await expect(readOverview(dir)).rejects.toThrow(`charts/${A}.json is damaged`);
  });
});
