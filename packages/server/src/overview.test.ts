import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readOverview } from "./overview.ts";
import { generateSampleData } from "./sample.ts";
import { ACCOUNTS_FILE, DataFileError, LABELS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-overview-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const account = (id: string): Account => ({
  id, name: id, institution: "Test Bank", type: "checking", balanceCents: 100, creditLimitCents: null,
});

const tx = (id: string, date: string, amountCents = -100): Transaction => ({
  id, accountId: "z", date, amountCents, description: id, merchant: null, pending: false, pendingTransactionId: null,
});

describe("readOverview", () => {
  it.each([["sandbox", "sandbox"], ["sample", "sample"], ["sandbox-2", "sample"], ["production", "production"], ["Production", "sample"]])("names the set of a %s directory", async (name, set) => {
    expect((await readOverview(join(tmpdir(), "finapp-none", name))).dataSet).toBe(set);
  });

  it("reads accounts in file order and every month, newest first by date then id", async () => {
    await writeDataFile(dir, ACCOUNTS_FILE, [account("z"), account("a")]);
    await writeTransactions(dir, "2025-12", [tx("m", "2025-12-31")]);
    await writeTransactions(dir, "2026-02", [tx("a", "2026-02-01"), tx("B", "2026-02-01"), tx("b", "2026-02-01"), tx("c", "2026-02-03")]);
    const overview = await readOverview(dir);
    expect(overview.accounts).toEqual([account("z"), account("a")]);
    // Plain string order: "b" > "a" > "B".
    expect(overview.transactions.map((t) => t.id)).toEqual(["c", "b", "a", "B", "m"]);
    expect(overview.cashFlow.map((m) => m.month)).toEqual(["2026-02", "2026-01", "2025-12"]);
    expect(overview.cashFlow[0]).toEqual({ month: "2026-02", inCents: 0, outCents: 400, netCents: -400 });
  });

  it("takes each category from the labels, or null", async () => {
    await writeTransactions(dir, "2026-02", [tx("a", "2026-02-01"), tx("constructor", "2026-02-02"), tx("t", "2026-02-03")]);
    await writeDataFile(dir, LABELS_FILE, { a: { category: "dining", setBy: "user" }, t: { category: "transfer", setBy: "agent" } });
    const overview = await readOverview(dir);
    expect(overview.transactions).toEqual([
      { ...tx("t", "2026-02-03"), category: "transfer", receipt: null },
      { ...tx("constructor", "2026-02-02"), category: null, receipt: null },
      { ...tx("a", "2026-02-01"), category: "dining", receipt: null },
    ]);
    expect(overview.cashFlow).toEqual([{ month: "2026-02", inCents: 0, outCents: 200, netCents: -200 }]);
  });

  it("gives empty arrays for a missing directory and creates nothing", async () => {
    const missing = join(dir, "sample");
    expect(await readOverview(missing)).toEqual({ accounts: [], transactions: [], cashFlow: [], categories: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [], metrics: [], metricProposals: [], receiptSuggestions: [], receiptChoices: [], forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null }, weeklyBudget: expect.objectContaining({ newestDate: null, spentCents: 0, budget: null }), costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] }, debtPayoff: expect.objectContaining({ asOf: null, debts: [], highestRate: null }), revision: expect.any(Number), charts: [], dataSet: "sample", exportsDir: join(missing, "exports") });
    expect(await readdir(dir)).toEqual([]);
  });

  it.each(["accounts.json", "labels.json", "transactions/2026-02.jsonl"])("rejects with DataFileError when %s is damaged", async (name) => {
    await mkdir(join(dir, "transactions"), { recursive: true });
    await writeFile(join(dir, name), "{nope");
    await expect(readOverview(dir)).rejects.toBeInstanceOf(DataFileError);
  });

  it("passes file system errors through", async () => {
    await mkdir(join(dir, "accounts.json"));
    await expect(readOverview(dir)).rejects.toMatchObject({ code: "EISDIR" });
  });
});

describe("cash flow of the sample data", () => {
  it("has 13 months whose net is the sum of the month's transactions", () => {
    const data = generateSampleData("2026-12-22");
    const months = monthlyCashFlow(data.accounts, data.transactions, data.labels);
    expect(months).toHaveLength(13);
    expect(months[0]?.month).toBe("2026-12");
    expect(months[12]?.month).toBe("2025-12");
    for (const entry of months) {
      const sum = data.transactions
        .filter((t) => t.date.startsWith(entry.month))
        .reduce((total, t) => total + t.amountCents, 0);
      expect(entry.netCents, entry.month).toBe(sum);
    }
  });
});
