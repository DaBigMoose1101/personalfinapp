// Spec 016, AC8: building and saving exports.
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildExport, saveExport } from "./exports.ts";
import { ChangeError } from "./labeling.ts";
import { readOverview } from "./overview.ts";
import { currentRevision } from "./queue.ts";
import { ACCOUNTS_FILE, BUDGETS_FILE, DataFileError, GOALS_FILE, LABELS_FILE, RULES_FILE, writeDataFile, writeTransactions } from "./storage.ts";
import * as xlsx from "./xlsx.ts";

vi.mock("./xlsx.ts", async (original) => {
  const real = await original<typeof import("./xlsx.ts")>();
  return { ...real, toXlsx: vi.fn(real.toXlsx) };
});

let base: string;
let dir: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "finapp-exports-"));
  dir = join(base, "sample");
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
    { id: "c1", name: "Card", institution: "Test Bank", type: "credit", balanceCents: -900, creditLimitCents: 1000 },
  ]);
  await writeDataFile(dir, LABELS_FILE, { t1: { category: "dining", setBy: "agent" } });
  await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
  await writeDataFile(dir, BUDGETS_FILE, { dining: 45000 });
  await writeDataFile(dir, GOALS_FILE, { car: { targetCents: 100, targetDate: null } });
  await writeTransactions(dir, "2026-02", [
    { id: "t1", accountId: "a1", date: "2026-02-01", amountCents: -100, description: "SHOP", merchant: "Shop", pending: false, pendingTransactionId: null },
  ]);
});
afterEach(async () => {
  vi.mocked(xlsx.toXlsx).mockClear();
  await rm(base, { recursive: true, force: true });
});

const csv = async (dataSet: Parameters<typeof buildExport>[1]["dataSet"]) =>
  (await buildExport(dir, { dataSet, format: "csv" })).body.toString("utf8");

describe("buildExport", () => {
  it("builds each data set with the effective labels and writes nothing", async () => {
    const before = await readdir(base, { recursive: true });
    const built = await buildExport(dir, { dataSet: "transactions", format: "csv" });
    expect(built).toMatchObject({ fileName: "transactions.csv", contentType: "text/csv; charset=utf-8", rows: 1 });
    expect(built.body.toString("utf8")).toBe(
      "\uFEFFDate,Account,Institution,Merchant,Description,Category,Amount,Pending\r\n2026-02-01,Checking,Test Bank,Shop,SHOP,shopping,-1.00,No\r\n",
    );
    expect(await csv("accounts")).toContain("Card,Test Bank,credit,-9.00,10.00\r\n");
    expect(await csv("debts")).toContain("Card,9.00,,\r\n");
    expect(await csv("cash-flow")).toContain("2026-02,0.00,1.00,-1.00\r\n");
    expect(await csv("spending")).toContain("2026-02,shopping,1.00,1\r\n");
    expect(await csv("budgets")).toContain("dining,450.00\r\n");
    expect(await csv("goals")).toContain("car,1.00,\r\n");
    expect(await csv("rules")).toContain("Shop,shopping\r\n");
    expect(await readdir(base, { recursive: true })).toEqual(before);
  });

  it("builds Excel", async () => {
    const built = await buildExport(dir, { dataSet: "budgets", format: "xlsx" });
    expect(built).toMatchObject({
      fileName: "budgets.xlsx", rows: 1,
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    expect(built.body.subarray(0, 2).toString()).toBe("PK");
  });

  it("reads only the files the data set needs", async () => {
    await writeFile(join(dir, "transactions", "2026-02.jsonl"), "not json\n");
    for (const set of ["accounts", "budgets", "goals", "rules"] as const) {
      await expect(buildExport(dir, { dataSet: set, format: "csv" }), set).resolves.toMatchObject({ fileName: `${set}.csv` });
    }
    await expect(buildExport(dir, { dataSet: "transactions", format: "csv" })).rejects.toBeInstanceOf(DataFileError);
    await writeFile(join(dir, "budgets.json"), "nope");
    await expect(buildExport(dir, { dataSet: "budgets", format: "csv" })).rejects.toThrow("budgets.json is damaged");
    await expect(buildExport(dir, { dataSet: "goals", format: "csv" })).resolves.toBeTruthy();
  });

  it("turns too many rows for Excel into a 400, and only that", async () => {
    vi.mocked(xlsx.toXlsx).mockImplementationOnce(() => { throw new RangeError("Too many rows for Excel"); });
    const error = await buildExport(dir, { dataSet: "accounts", format: "xlsx" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChangeError);
    expect(error).toMatchObject({ status: 400, message: "That is too many rows for Excel. Export it as CSV instead." });
    vi.mocked(xlsx.toXlsx).mockImplementationOnce(() => { throw new RangeError("other"); });
    await expect(buildExport(dir, { dataSet: "accounts", format: "xlsx" })).rejects.toThrow("other");
  });
});

describe("saveExport", () => {
  it("writes the built bytes privately, replaces them, and leaves no temporary file", async () => {
    const revision = currentRevision();
    const reply = await saveExport(dir, { dataSet: "transactions", format: "csv" });
    expect(reply).toEqual({ dataSet: "transactions", format: "csv", file: "exports/transactions.csv", rows: 1 });
    expect(currentRevision()).toBe(revision + 1);
    const path = join(dir, "exports", "transactions.csv");
    expect((await stat(join(dir, "exports"))).mode & 0o777).toBe(0o700);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await readFile(path, "utf8")).toBe(await csv("transactions"));

    await writeFile(path, "old");
    await saveExport(dir, { dataSet: "transactions", format: "csv" });
    expect(await readFile(path, "utf8")).toBe(await csv("transactions"));
    await saveExport(dir, { dataSet: "rules", format: "xlsx" });
    expect((await readdir(join(dir, "exports"))).sort()).toEqual(["rules.xlsx", "transactions.csv"]);
    const built = await buildExport(dir, { dataSet: "rules", format: "xlsx" });
    expect((await readFile(join(dir, "exports", "rules.xlsx"))).equals(built.body)).toBe(true);
  });

  it("keeps the earlier file when a data file is damaged", async () => {
    await mkdir(join(dir, "exports"), { recursive: true });
    await writeFile(join(dir, "exports", "budgets.csv"), "earlier");
    await writeFile(join(dir, "budgets.json"), "nope");
    await expect(saveExport(dir, { dataSet: "budgets", format: "csv" })).rejects.toThrow("budgets.json is damaged");
    expect(await readFile(join(dir, "exports", "budgets.csv"), "utf8")).toBe("earlier");
    expect(await readdir(join(dir, "exports"))).toEqual(["budgets.csv"]);
  });
});

describe("Overview.exportsDir", () => {
  it("is the full path of the folder, which reading does not create", async () => {
    expect((await readOverview(dir)).exportsDir).toBe(join(dir, "exports"));
    expect(await readdir(dir)).not.toContain("exports");
    await saveExport(dir, { dataSet: "goals", format: "csv" });
    expect(await readdir((await readOverview(dir)).exportsDir)).toEqual(["goals.csv"]);
  });
});
