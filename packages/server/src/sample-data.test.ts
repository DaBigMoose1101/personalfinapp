// main() is the program itself, so it is run as a process. HOME and FINAPP_DATA_DIR always
// point into a temporary directory, so the real data directory is never touched.
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = fileURLToPath(new URL("./sample-data.ts", import.meta.url));
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
let temp: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), "finapp-sample-data-"));
});
afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

function run(command: string, args: string[], dataDir: string) {
  return spawnSync(command, args, {
    cwd: command === "npm" ? ROOT : temp,
    env: { ...process.env, HOME: temp, FINAPP_DATA_DIR: dataDir, NODE_OPTIONS: "" },
    encoding: "utf8",
  });
}

const message = (dir: string) => new RegExp(`^Wrote (\\d+) sample transactions to ${dir}/sample\\n$`);

describe("sample-data", () => {
  it("runs from npm, prints the count and creates the files", async () => {
    const dataDir = join(temp, "data");
    const result = run("npm", ["run", "--silent", "sample-data"], dataDir);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(result.stdout).toMatch(message(dataDir));
    const sample = join(dataDir, "sample");
    expect((await readdir(sample)).sort()).toEqual(
      ["accounts.json", "budgets.json", "categories.json", "debt-inputs.json", "email-receipts.json", "goals.json", "labels.json", "liabilities.json", "rules.json", "transactions"],
    );
    let lines = 0;
    for (const name of await readdir(join(sample, "transactions"))) {
      lines += (await readFile(join(sample, "transactions", name), "utf8")).split("\n").length - 1;
    }
    expect(Number(result.stdout.match(message(dataDir))![1])).toBe(lines);
  });

  it("replaces only old month files when run again", async () => {
    const dataDir = join(temp, "data");
    expect(run(process.execPath, [SCRIPT], dataDir).status).toBe(0);
    await writeFile(join(dataDir, "sample", "transactions", "2001-01.jsonl"), "old");
    await writeFile(join(dataDir, "sample", "keep.txt"), "keep");
    await mkdir(join(dataDir, "production"));
    await writeFile(join(dataDir, "production", "keep.txt"), "keep");
    expect(run(process.execPath, [SCRIPT], dataDir).status).toBe(0);
    expect(await readdir(join(dataDir, "sample", "transactions"))).not.toContain("2001-01.jsonl");
    expect(await readFile(join(dataDir, "sample", "keep.txt"), "utf8")).toBe("keep");
    expect(await readFile(join(dataDir, "production", "keep.txt"), "utf8")).toBe("keep");
  });

  it("uses the default directory under HOME when unset", async () => {
    const result = run(process.execPath, [SCRIPT], "");
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(message(join(temp, ".local/share/personalfinapp")));
  });

  it("fails with only the message for a relative directory", async () => {
    const result = run(process.execPath, [SCRIPT], "data");
    expect(result.stderr).toBe("FINAPP_DATA_DIR must be an absolute path\n");
    expect(result.stdout).toBe("");
    expect(result.status).toBe(1);
    expect(await readdir(temp)).toEqual([]);
  });

  it("fails with only the message when the directory cannot be made", async () => {
    await writeFile(join(temp, "file"), "x");
    const result = run(process.execPath, [SCRIPT], join(temp, "file"));
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toMatch(/^ENOTDIR[^\n]*\n$/);
  });
});

describe("sample-data and the Plaid files", () => {
  it("leaves production data and every config file byte-identical", async () => {
    const dataDir = join(temp, ".local/share/personalfinapp");
    const config = join(temp, ".config/personalfinapp");
    await mkdir(join(dataDir, "production", "transactions"), { recursive: true });
    await mkdir(config, { recursive: true });
    const kept = [
      join(dataDir, "production", "accounts.json"),
      join(dataDir, "production", "transactions", "2026-01.jsonl"),
      join(config, ".env"),
      join(config, "plaid-items.production.json"),
      join(config, "plaid-items.sandbox.json"),
      join(config, "plaid-slots.production.json"),
    ];
    for (const path of kept) await writeFile(path, `kept  ${path}`);
    expect(run(process.execPath, [SCRIPT], "").status).toBe(0);
    for (const path of kept) expect(await readFile(path, "utf8")).toBe(`kept  ${path}`);
    expect((await readdir(config)).sort()).toEqual([".env", "plaid-items.production.json", "plaid-items.sandbox.json", "plaid-slots.production.json"]);
  });
});
