import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readAgentReport } from "./agent-api.ts";
import { readDataSet } from "./overview.ts";
import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const ACCOUNT: Account = {
  id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null,
};
const tx = (id: string, date: string): Transaction => ({
  id, accountId: "a1", date, amountCents: -100, description: id, merchant: null, pending: false, pendingTransactionId: null,
});

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-agent-api-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function seed() {
  await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
  await writeTransactions(dir, "2026-02", [tx("c", "2026-02-09"), tx("b", "2026-02-01")]);
  await writeTransactions(dir, "2026-01", [tx("a", "2026-01-01")]);
  await writeDataFile(dir, LABELS_FILE, { a: { category: "dining", setBy: "user" } });
}

const json = async (name: string, query = "") => {
  const reply = await readAgentReport(dir, name, query);
  expect(reply.status).toBe(200);
  return JSON.parse(reply.body);
};

describe("readDataSet", () => {
  it("reads accounts, labels and every month, oldest month first, in file order", async () => {
    await seed();
    // writeTransactions sorts, so this out-of-order month is written by hand.
    const lines = [tx("c", "2026-02-09"), tx("b", "2026-02-01")].map((t) => JSON.stringify(t)).join("\n");
    await writeFile(join(dir, "transactions", "2026-02.jsonl"), `${lines}\n`);
    const data = await readDataSet(dir);
    expect(data.accounts).toEqual([ACCOUNT]);
    expect(data.labels).toEqual({ a: { category: "dining", setBy: "user" } });
    expect(data.transactions.map((t) => t.id)).toEqual(["a", "c", "b"]);
  });

  it("gives empty values for a missing directory and creates nothing", async () => {
    expect(await readDataSet(join(dir, "sample"))).toEqual({ accounts: [], transactions: [], labels: {} });
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("readAgentReport", () => {
  it("replies with each of the four reports", async () => {
    await seed();
    expect((await json("accounts")).totals.cash).toBe("$5.00");
    expect((await json("transactions")).total).toBe(3);
    expect((await json("cash-flow")).months.map((m: { month: string }) => m.month)).toEqual(["2026-02", "2026-01"]);
    expect((await json("money-flow")).totals.out).toBe("$3.00");
  });

  it("applies the query, turning limit, offset and months into numbers", async () => {
    await seed();
    const page = await json("transactions", "limit=1&offset=1&accountId=a1");
    expect(page.transactions.map((t: { id: string }) => t.id)).toEqual(["b"]);
    expect(page.nextOffset).toBe(2);
    expect((await json("cash-flow", "months=1&toMonth=2026-01")).months).toHaveLength(1);
    expect((await json("money-flow", "groupBy=merchant&limit=5")).goesTo.groups[0].untrusted).toEqual({ merchant: null });
  });

  it("decodes the query and keeps numeric-looking text as text", async () => {
    await writeTransactions(dir, "2026-02", [{ ...tx("x", "2026-02-01"), accountId: "a1", description: "A&B 42" }]);
    await writeDataFile(dir, ACCOUNTS_FILE, [ACCOUNT]);
    expect((await json("transactions", "search=a%26b+42")).total).toBe(1);
    expect((await json("transactions", "search=42")).total).toBe(1);
  });

  it.each(["", "overview", "constructor", "__proto__", "toString", "accounts/", "../overview", "Accounts"])(
    "answers 404 to the name %j",
    async (name) => {
      expect(await readAgentReport(dir, name, "")).toEqual({ status: 404, body: "Not found" });
    },
  );

  it.each([
    ["transactions", "limit=SECRET", "Invalid input: limit"],
    ["transactions", "limit=1e1", "Invalid input: limit"],
    ["transactions", "limit=%2010", "Invalid input: limit"],
    ["transactions", "limit=00000001", "Invalid input: limit"],
    ["transactions", "offset=-1", "Invalid input: offset"],
    ["transactions", "from=SECRET", "Invalid input: from"],
    ["transactions", "from=2026-02-02&to=2026-02-01", "Invalid input: from"],
    ["transactions", "SECRET=1", "Invalid input"],
    ["transactions", "limit=1&limit=2", "Invalid input"],
    ["transactions", "SECRET=1&SECRET=1", "Invalid input"],
    ["accounts", "SECRET=1", "Invalid input"],
    ["accounts", "__proto__=1", "Invalid input"],
    ["transactions", "__proto__=SECRET", "Invalid input"],
    ["cash-flow", "%5F%5Fproto%5F%5F=1", "Invalid input"],
    ["money-flow", "limit=1&__proto__=1", "Invalid input"],
    ["cash-flow", "months=37", "Invalid input: months"],
    ["money-flow", "groupBy=SECRET", "Invalid input: groupBy"],
    ["transactions", "accountId=SECRET", "No account has that id"],
  ])("answers 400 to %s?%s without echoing it", async (name, query, body) => {
    await seed();
    expect(await readAgentReport(dir, name, query)).toEqual({ status: 400, body });
  });

  it.each(["a=1&a=2", "__proto__=1", "limit=SECRET"])("answers 404 to an unknown name before looking at %s", async (query) => {
    expect(await readAgentReport(dir, "bogus", query)).toEqual({ status: 404, body: "Not found" });
  });

  it("checks the input before reading any data", async () => {
    await writeFile(join(dir, "accounts.json"), "not json");
    expect((await readAgentReport(dir, "transactions", "limit=0")).status).toBe(400);
    await expect(readAgentReport(dir, "transactions", "")).rejects.toThrow(DataFileError);
  });

  it("passes other storage errors through", async () => {
    await mkdir(join(dir, "labels.json"));
    await expect(readAgentReport(dir, "accounts", "")).rejects.toMatchObject({ code: "EISDIR" });
  });
});
