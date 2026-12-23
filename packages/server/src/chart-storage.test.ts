// AC6: the chart files.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChartSpec } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DataFileError, deleteChart, listChartIds, listCharts, writeChart } from "./storage.ts";

const A = "11111111-1111-4111-8111-111111111111";
const B = "abcdefab-2222-4222-8222-222222222222";
const SPEC: ChartSpec = { title: "Dining", type: "bar", show: ["out"], groupBy: "month", months: 12 };
const BAD_IDS = ["../rules", "..", "", A.toUpperCase().replace("1", "A"), `${A}\n`, `${A}/x`, `../${A}`];

let base: string;
let dir: string;
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-chart-files-"));
  dir = join(base, "sample");
});
afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

const files = async () => (await readdir(base, { recursive: true })).sort();

describe("chart files", () => {
  it("writes, lists by id, replaces and deletes", async () => {
    await writeChart(dir, B, { ...SPEC, title: "Two" });
    await writeChart(dir, A, SPEC);
    expect(await listChartIds(dir)).toEqual([A, B]);
    expect(await listCharts(dir)).toEqual([{ id: A, spec: SPEC }, { id: B, spec: { ...SPEC, title: "Two" } }]);
    expect(JSON.parse(await readFile(join(dir, "charts", `${A}.json`), "utf8"))).toEqual(SPEC);
    await writeChart(dir, A, { ...SPEC, months: 3 });
    expect((await listCharts(dir))[0]!.spec.months).toBe(3);
    await deleteChart(dir, A);
    await deleteChart(dir, A);
    expect(await listChartIds(dir)).toEqual([B]);
  });

  it("gives [] for a missing directory and creates nothing", async () => {
    expect(await listChartIds(dir)).toEqual([]);
    expect(await listCharts(dir)).toEqual([]);
    expect(await files()).toEqual([]);
  });

  it("ignores other names and directories", async () => {
    const folder = join(dir, "charts");
    await mkdir(join(folder, `${B}.json`), { recursive: true });
    for (const name of ["notes.json", `${A}.txt`, `${A}.json.tmp`, "ABCDEFAB-2222-4222-8222-222222222222.json"]) {
      await writeFile(join(folder, name), "junk");
    }
    expect(await listChartIds(dir)).toEqual([]);
    expect(await listCharts(dir)).toEqual([]);
  });

  it("refuses to write an invalid spec", async () => {
    await expect(writeChart(dir, A, { ...SPEC, months: 99 })).rejects.toThrow(DataFileError);
    expect(await files()).toEqual([]);
  });

  it.each(["not SECRETMARKER", '{"title":"SECRETMARKER"}', '{"SECRETMARKER":1}'])("rejects a damaged file without its contents: %s", async (text) => {
    await mkdir(join(dir, "charts"), { recursive: true });
    await writeFile(join(dir, "charts", `${A}.json`), text);
    expect(await listChartIds(dir)).toEqual([A]);
    const error = await listCharts(dir).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(DataFileError);
    expect(String(error)).toContain(`charts/${A}.json is damaged`);
    expect(String(error)).not.toContain("SECRETMARKER");
  });

  it.each(BAD_IDS)("refuses the id %j and touches nothing", async (id) => {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "rules.json"), "{}");
    await expect(writeChart(dir, id, SPEC)).rejects.toThrow(new RangeError("Bad chart id"));
    await expect(deleteChart(dir, id)).rejects.toThrow(new RangeError("Bad chart id"));
    expect(await files()).toEqual(["sample", "sample/rules.json"]);
  });
});
