// Spec 015: metric files, with the rules of the chart functions.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MetricSpec } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeSampleData } from "./sample.ts";
import { DataFileError, deleteMetric, listMetricIds, listMetrics, writeMetric } from "./storage.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const spec: MetricSpec = { name: "Dining", operation: "sum", of: "out", groupBy: "none", months: 3, fullMonths: true };

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "finapp-metric-files-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

const put = async (name: string, text: string) => {
  await mkdir(join(dir, "metrics"), { recursive: true });
  await writeFile(join(dir, "metrics", name), text);
};

describe("metric files", () => {
  it("writes, lists in id order and deletes", async () => {
    expect(await listMetricIds(dir)).toEqual([]);
    expect(await listMetrics(dir)).toEqual([]);
    await writeMetric(dir, B, { ...spec, name: "B" });
    await writeMetric(dir, A, spec);
    expect(await listMetricIds(dir)).toEqual([A, B]);
    expect(await listMetrics(dir)).toEqual([{ id: A, spec }, { id: B, spec: { ...spec, name: "B" } }]);
    await deleteMetric(dir, A);
    await deleteMetric(dir, A);
    expect(await listMetricIds(dir)).toEqual([B]);
  });

  it("ignores other names and directories", async () => {
    await put("notes.json", "x");
    await put(`${A.toUpperCase()}.json.tmp`, "x");
    await put(`${A}.json.bak`, "x");
    await mkdir(join(dir, "metrics", `${B}.json`));
    expect(await listMetricIds(dir)).toEqual([]);
    await put(`${A}.json`, JSON.stringify(spec));
    expect(await listMetrics(dir)).toEqual([{ id: A, spec }]);
  });

  it("refuses ids that are not UUIDs before touching the disk", async () => {
    await writeFile(join(dir, "rules.json"), "{}");
    for (const id of ["../rules", "a", A.toUpperCase() + "x", `${A}/../../rules`]) {
      await expect(writeMetric(dir, id, spec)).rejects.toThrow(new RangeError("Bad metric id"));
      await expect(deleteMetric(dir, id)).rejects.toThrow(new RangeError("Bad metric id"));
    }
    expect(await readdir(dir)).toEqual(["rules.json"]);
    expect(await readFile(join(dir, "rules.json"), "utf8")).toBe("{}");
  });

  it("names a damaged file without its contents, and refuses to write a bad definition", async () => {
    for (const text of ["SECRETMARKER", JSON.stringify({ ...spec, formula: "SECRETMARKER" })]) {
      await put(`${A}.json`, text);
      const error = await listMetrics(dir).then(() => null, (e: unknown) => e as Error);
      expect(error).toBeInstanceOf(DataFileError);
      expect(error!.message).toContain(`metrics/${A}.json is damaged`);
      expect(error!.message).not.toContain("SECRETMARKER");
    }
    await expect(writeMetric(dir, B, { ...spec, months: 99 })).rejects.toBeInstanceOf(DataFileError);
    expect(await readdir(join(dir, "metrics"))).toEqual([`${A}.json`]);
  });

  it("is cleared by the sample data, damaged files included, and nothing else", async () => {
    await mkdir(join(dir, "sample", "metrics"), { recursive: true });
    await mkdir(join(dir, "sandbox", "metrics"), { recursive: true });
    await writeMetric(join(dir, "sample"), A, spec);
    await writeFile(join(dir, "sample", "metrics", `${B}.json`), "damaged");
    await writeFile(join(dir, "sample", "metrics", "keep.txt"), "x");
    await writeMetric(join(dir, "sandbox"), A, spec);
    await writeSampleData(dir, "2026-12-22");
    expect(await readdir(join(dir, "sample", "metrics"))).toEqual(["keep.txt"]);
    expect(await readdir(join(dir, "sandbox", "metrics"))).toEqual([`${A}.json`]);
  });
});
