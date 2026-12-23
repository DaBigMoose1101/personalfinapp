import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ACCOUNTS_FILE,
  DataFileError,
  dataSetDir,
  LABELS_FILE,
  LIABILITIES_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  RULES_FILE,
  writeDataFile,
  writeFileAtomic,
  writeTransactions,
} from "./storage.ts";

const MARKER = "SECRETMARKER";
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-storage-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function put(name: string, text: string): Promise<void> {
  await mkdir(dirname(join(dir, name)), { recursive: true });
  await writeFile(join(dir, name), text);
}

const get = (name: string) => readFile(join(dir, name), "utf8");
const everything = async () => (await readdir(dir, { recursive: true })).sort();

async function failure(promise: Promise<unknown>): Promise<Error> {
  try {
    await promise;
  } catch (error) {
    return error as Error;
  }
  throw new Error("expected a rejection");
}

async function expectDataError(promise: Promise<unknown>, message: string): Promise<void> {
  const error = await failure(promise);
  expect(error.message).toBe(message);
  expect(error).toBeInstanceOf(DataFileError);
  expect(error.cause).toBeUndefined();
  expect(`${error.stack}${JSON.stringify(error)}`).not.toContain(MARKER);
}

const account: Account = {
  id: "a1",
  name: "Checking",
  institution: "Test Bank",
  type: "checking",
  balanceCents: 100,
  creditLimitCents: null,
};

function txn(id: string, date: string, extra: Partial<Transaction> = {}): Transaction {
  return {
    id,
    accountId: "a1",
    date,
    amountCents: -100,
    description: "d",
    merchant: null,
    pending: false,
    pendingTransactionId: null,
    ...extra,
  };
}

const line = (t: object) => JSON.stringify(t) + "\n";

describe("dataSetDir", () => {
  it.each(["sample", "sandbox", "production"] as const)("joins %s", (set) => {
    expect(dataSetDir("/srv/money", set)).toBe(`/srv/money/${set}`);
  });
});

describe("writeFileAtomic", () => {
  it("creates parents (0700) and the file (0600), leaving no temporary file", async () => {
    await writeFileAtomic(join(dir, "a", "b", "f.txt"), "héllo\n");
    expect(await get("a/b/f.txt")).toBe("héllo\n");
    expect((await stat(join(dir, "a"))).mode & 0o777).toBe(0o700);
    expect((await stat(join(dir, "a", "b"))).mode & 0o777).toBe(0o700);
    expect((await stat(join(dir, "a", "b", "f.txt"))).mode & 0o777).toBe(0o600);
    expect(await everything()).toEqual(["a", "a/b", "a/b/f.txt"]);
  });

  it("replaces a file, giving it mode 0600", async () => {
    await put("f.txt", "old contents that are longer");
    await chmod(join(dir, "f.txt"), 0o644);
    await writeFileAtomic(join(dir, "f.txt"), "new");
    expect(await get("f.txt")).toBe("new");
    expect((await stat(join(dir, "f.txt"))).mode & 0o777).toBe(0o600);
  });

  it("handles concurrent writes to one path", async () => {
    const texts = ["a", "b", "c", "d", "e"].map((c) => c.repeat(10_000));
    await Promise.all(texts.map((text) => writeFileAtomic(join(dir, "f"), text)));
    expect(texts).toContain(await get("f"));
    expect(await everything()).toEqual(["f"]);
  });

  it("removes the temporary file and keeps the original error when rename fails", async () => {
    await put("target/inside", "keep");
    const error = (await failure(writeFileAtomic(join(dir, "target"), "x"))) as NodeJS.ErrnoException;
    expect(error.code).toMatch(/^(EISDIR|ENOTEMPTY|EEXIST)$/);
    expect(await everything()).toEqual(["target", "target/inside"]);
    expect(await get("target/inside")).toBe("keep");
  });
});

describe("readDataFile and writeDataFile", () => {
  it("names the files", () => {
    // Fails on the skeleton through the read.
    return Promise.all(
      [ACCOUNTS_FILE, LIABILITIES_FILE, LABELS_FILE, RULES_FILE].map(async (file) => {
        expect(file.name).toMatch(/^(accounts|liabilities|labels|rules)\.json$/);
        expect(await readDataFile<unknown>(dir, file)).toEqual(file.empty());
      }),
    );
  });

  it("reads missing files as empty, creating nothing", async () => {
    expect(await readDataFile(dir, ACCOUNTS_FILE)).toEqual([]);
    expect(await readDataFile(join(dir, "nowhere"), LIABILITIES_FILE)).toEqual([]);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual({});
    expect(await readDataFile(dir, RULES_FILE)).toEqual({});
    expect(await everything()).toEqual([]);
  });

  it("round-trips all four files", async () => {
    const accounts = [account, { ...account, id: "a2", creditLimitCents: 5 }];
    const liabilities = [
      { accountId: "a1", aprPercent: 22.99, minimumPaymentCents: null, nextPaymentDueDate: null },
    ];
    const labels = { t1: { category: "dining" as const, setBy: "user" as const } };
    const rules = { "Corner Market": "groceries" as const };
    await writeDataFile(dir, ACCOUNTS_FILE, accounts);
    await writeDataFile(dir, LIABILITIES_FILE, liabilities);
    await writeDataFile(dir, LABELS_FILE, labels);
    await writeDataFile(dir, RULES_FILE, rules);
    expect(await readDataFile(dir, ACCOUNTS_FILE)).toEqual(accounts);
    expect(await readDataFile(dir, LIABILITIES_FILE)).toEqual(liabilities);
    expect(await readDataFile(dir, LABELS_FILE)).toEqual(labels);
    expect(await readDataFile(dir, RULES_FILE)).toEqual(rules);
    expect(await get("rules.json")).toBe('{\n  "Corner Market": "groceries"\n}\n');
    expect((await stat(join(dir, "rules.json"))).mode & 0o777).toBe(0o600);
  });

  it.each([`{"${MARKER}`, MARKER, "", "[1,]"])("reports bad JSON %j", async (text) => {
    await put("accounts.json", text);
    await expectDataError(readDataFile(dir, ACCOUNTS_FILE), "accounts.json is damaged: not valid JSON");
  });

  it.each([
    [[{ ...account, balanceCents: MARKER }], " at 0.balanceCents"],
    [[account, { ...account, id: "a2", type: MARKER }], " at 1.type"],
    [[{ ...account, [MARKER]: MARKER }], " at 0"],
    [[account, account], ""],
    [{ [MARKER]: 1 }, ""],
  ])("reports a schema failure %#", async (value, where) => {
    await put("accounts.json", JSON.stringify(value));
    await expectDataError(
      readDataFile(dir, ACCOUNTS_FILE),
      `accounts.json is damaged: invalid value${where}`,
    );
  });

  it.each([
    [RULES_FILE, { [MARKER]: " pets " }, "*"],
    [RULES_FILE, { [`${MARKER}.a.b`]: " pets " }, "*"],
    [RULES_FILE, { "12345": " pets " }, "*"],
    [LABELS_FILE, { [MARKER]: { category: " pets ", setBy: "user" } }, "*.category"],
    [LABELS_FILE, { [MARKER]: { category: "dining", setBy: "user", [MARKER]: 1 } }, "*"],
    [LABELS_FILE, { [MARKER]: MARKER }, "*"],
  ])("never puts a record key in the message %#", async (file, value, where) => {
    await put(file.name, JSON.stringify(value));
    await expectDataError(
      readDataFile<unknown>(dir, file),
      `${file.name} is damaged: invalid value at ${where}`,
    );
    await expectDataError(
      writeDataFile<unknown>(dir, file, value),
      `Refusing to write ${file.name}: invalid value at ${where}`,
    );
  });

  it("passes other file system errors through", async () => {
    await mkdir(join(dir, "accounts.json"));
    const error = (await failure(readDataFile(dir, ACCOUNTS_FILE))) as NodeJS.ErrnoException;
    expect(error).not.toBeInstanceOf(DataFileError);
    expect(error.code).toBe("EISDIR");
  });

  it("refuses an invalid value and leaves the old file unchanged", async () => {
    await put("accounts.json", "  old bytes\r\n");
    const bad = [{ ...account, name: MARKER, balanceCents: 1.5 }];
    await expectDataError(
      writeDataFile(dir, ACCOUNTS_FILE, bad),
      "Refusing to write accounts.json: invalid value at 0.balanceCents",
    );
    await expectDataError(
      writeDataFile(dir, ACCOUNTS_FILE, [account, account]),
      "Refusing to write accounts.json: invalid value",
    );
    expect(await get("accounts.json")).toBe("  old bytes\r\n");
    expect(await everything()).toEqual(["accounts.json"]);
  });

  it("creates nothing when refusing to write", async () => {
    await expectDataError(
      writeDataFile(join(dir, "set"), ACCOUNTS_FILE, [{ ...account, id: "" }]),
      "Refusing to write accounts.json: invalid value at 0.id",
    );
    expect(await everything()).toEqual([]);
  });
});

describe("listTransactionMonths", () => {
  it("is empty without the directory", async () => {
    expect(await listTransactionMonths(dir)).toEqual([]);
  });

  it("lists only month files, oldest first", async () => {
    for (const name of [
      "2026-12.jsonl",
      "2025-01.jsonl",
      "2026-02.jsonl",
      "2026-00.jsonl",
      "2026-13.jsonl",
      "2026-1.jsonl",
      "2026-03.json",
      "2026-04.jsonl.tmp",
      "x2026-05.jsonl",
      "notes.txt",
    ]) {
      await put(`transactions/${name}`, "");
    }
    await mkdir(join(dir, "transactions", "2026-06.jsonl"));
    expect(await listTransactionMonths(dir)).toEqual(["2025-01", "2026-02", "2026-12"]);
  });

  it("passes other file system errors through", async () => {
    await put("transactions", "a file");
    const error = (await failure(listTransactionMonths(dir))) as NodeJS.ErrnoException;
    expect(error.code).toBe("ENOTDIR");
  });
});

const MONTH_FILE = "transactions/2026-12.jsonl";

describe("readTransactions", () => {
  it("reads a missing month as empty", async () => {
    expect(await readTransactions(dir, "2026-12")).toEqual([]);
    expect(await everything()).toEqual([]);
  });

  it("skips blank lines and keeps file order", async () => {
    const a = txn("b", "2026-12-02");
    const b = txn("a", "2026-12-01");
    await put(MONTH_FILE, `\n${line(a)}   \n\n${line(b)}`);
    expect(await readTransactions(dir, "2026-12")).toEqual([a, b]);
  });

  it.each([
    ["bad JSON", `{"${MARKER}\n`],
    ["a schema failure", line(txn("t2", "2026-12-01", { description: MARKER, amountCents: 1.5 }))],
    ["an unknown key", line({ ...txn("t2", "2026-12-01"), [MARKER]: 1 })],
    ["a date outside the month", line(txn("t2", "2026-11-30", { description: MARKER }))],
    ["a repeated id", line(txn("t1", "2026-12-02", { description: MARKER }))],
    ["null", "null\n"],
  ])("reports the line with %s, counting blank lines", async (_name, bad) => {
    await put(MONTH_FILE, `${line(txn("t1", "2026-12-01"))}\n${bad}`);
    await expectDataError(
      readTransactions(dir, "2026-12"),
      `${MONTH_FILE} is damaged: line 3`,
    );
  });

  it("passes other file system errors through", async () => {
    await mkdir(join(dir, MONTH_FILE), { recursive: true });
    const error = (await failure(readTransactions(dir, "2026-12"))) as NodeJS.ErrnoException;
    expect(error.code).toBe("EISDIR");
  });
});

describe("writeTransactions", () => {
  it("writes sorted lines, reads them back, and leaves the input alone", async () => {
    const input = [
      txn("b", "2026-12-02"),
      txn("a", "2026-12-02"),
      txn("B", "2026-12-02"),
      txn("z", "2026-12-01", { description: "two\nlines", merchant: "M", pendingTransactionId: "p" }),
    ];
    const copy = structuredClone(input);
    await writeTransactions(dir, "2026-12", input);
    expect(input).toEqual(copy);
    const sorted = [input[3]!, input[2]!, input[1]!, input[0]!];
    expect(await readTransactions(dir, "2026-12")).toEqual(sorted);
    const text = await get(MONTH_FILE);
    expect(text.endsWith("\n")).toBe(true);
    expect(text.split("\n").slice(0, -1).map((l) => JSON.parse(l))).toEqual(sorted);
    expect((await stat(join(dir, MONTH_FILE))).mode & 0o777).toBe(0o600);
    expect((await stat(join(dir, "transactions"))).mode & 0o777).toBe(0o700);
  });

  it("writes an empty file for no transactions", async () => {
    await put(MONTH_FILE, "old\n");
    await writeTransactions(dir, "2026-12", []);
    expect(await get(MONTH_FILE)).toBe("");
  });

  it.each([
    ["an invalid item", txn("t2", "2026-12-01", { description: MARKER, amountCents: 0.5 })],
    ["a date outside the month", txn("t2", "2027-12-01", { description: MARKER })],
    ["a repeated id", txn("t1", "2026-12-02", { description: MARKER })],
  ])("rejects %s and writes nothing", async (_name, bad) => {
    await put(MONTH_FILE, "old bytes");
    await expectDataError(
      writeTransactions(dir, "2026-12", [txn("t1", "2026-12-09"), bad]),
      `Refusing to write ${MONTH_FILE}: invalid item 1`,
    );
    expect(await get(MONTH_FILE)).toBe("old bytes");
    expect(await everything()).toEqual(["transactions", MONTH_FILE]);
  });
});

describe("malformed months", () => {
  it.each([
    "2026-13",
    "2026-00",
    "2026-1",
    "",
    "../x",
    "../../2026-12",
    "2026-12/../../x",
    "2026-12\n",
    " 2026-12",
    "2026-12.jsonl",
  ])("rejects %j before touching the disk", async (month) => {
    const set = join(dir, "set");
    await put("set/x.jsonl", `${MARKER}\n`);
    await put("x", "file");
    for (const promise of [
      readTransactions(set, month),
      writeTransactions(set, month, []),
      readTransactions(join(dir, "x"), month), // any disk access here would give ENOTDIR
    ]) {
      const error = await failure(promise);
      expect(error).toBeInstanceOf(RangeError);
      expect(error.message).toBe("Month must look like 2026-12");
    }
    expect(await everything()).toEqual(["set", "set/x.jsonl", "x"]);
  });
});
