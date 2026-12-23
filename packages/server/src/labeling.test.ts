import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountsReport, moneyFlowReport, transactionsReport } from "@finapp/shared/reports";
import { moneyFlowInput, transactionsInput } from "@finapp/shared/agent-inputs";
import type { Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addCategory, approveRule, ChangeError, labelTransactions, proposeRule, rejectRule, removeRule, setUserLabel } from "./labeling.ts";
import { readDataSet, readLabelSources, readOverview } from "./overview.ts";
import {
  ACCOUNTS_FILE, CATEGORIES_FILE, DataFileError, LABELS_FILE, listRuleProposals, readDataFile, RULES_FILE, writeDataFile, writeRuleProposal,
  writeTransactions,
} from "./storage.ts";

const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
const NO_PROPOSAL = "That suggestion is no longer waiting.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

let dir: string;
const tx = (id: string, merchant: string | null, date = "2026-02-01"): Transaction => ({
  id, accountId: "a1", date, amountCents: -100, description: id, merchant, pending: false, pendingTransactionId: null,
});
const TXS = [tx("mine", "Shop"), tx("agent", "Shop"), tx("bare", "Shop"), tx("cafe", "Cafe"), tx("constructor", null)];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-labeling-"));
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-02", TXS);
  await writeDataFile(dir, LABELS_FILE, {
    mine: { category: "dining", setBy: "user" },
    agent: { category: "travel", setBy: "agent" },
  });
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const labels = () => readDataFile(dir, LABELS_FILE);
const rules = () => readDataFile(dir, RULES_FILE);
const text = (name: string) => readFile(join(dir, name), "utf8");
const categories = async () =>
  Object.fromEntries((await readOverview(dir)).transactions.map((t) => [t.id, t.category]));

async function refusal(promise: Promise<unknown>, status: number, message: string) {
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect(error).toMatchObject({ status, message });
}

describe("readLabelSources", () => {
  it("returns the raw files, and readDataSet the effective labels", async () => {
    await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
    const sources = await readLabelSources(dir);
    expect(sources.rules).toEqual({ Shop: "shopping" });
    expect(sources.labels).toEqual(await labels());
    expect(sources.accounts).toHaveLength(1);
    expect(sources.transactions).toHaveLength(5);
    const data = await readDataSet(dir);
    expect(Object.keys(data).sort()).toEqual(["accounts", "labels", "transactions"]);
    expect(data.labels).toEqual({
      mine: { category: "dining", setBy: "user" },
      agent: { category: "shopping", setBy: "user" },
      bare: { category: "shopping", setBy: "user" },
    });
  });

  it("rejects a damaged rules file", async () => {
    await writeFile(join(dir, "rules.json"), "no");
    await expect(readDataSet(dir)).rejects.toThrow("rules.json is damaged: not valid JSON");
  });
});

describe("readOverview", () => {
  it("lists rules and proposals by plain merchant order with their counts", async () => {
    await writeDataFile(dir, RULES_FILE, { cafe: "fees", Shop: "shopping", Cafe: "dining" });
    await writeRuleProposal(dir, "11111111-1111-4111-8111-111111111111", { kind: "rule", merchant: "Shop", category: "fees" });
    await writeRuleProposal(dir, "22222222-2222-4222-8222-222222222222", { kind: "rule", merchant: "Cafe", category: "dining" });
    const overview = await readOverview(dir);
    expect(overview.rules).toEqual([
      { merchant: "Cafe", category: "dining", matching: 1 },
      { merchant: "Shop", category: "shopping", matching: 3 },
      { merchant: "cafe", category: "fees", matching: 0 },
    ]);
    expect(overview.ruleProposals).toEqual([
      { id: "22222222-2222-4222-8222-222222222222", merchant: "Cafe", category: "dining", matching: 1, changing: 0 },
      { id: "11111111-1111-4111-8111-111111111111", merchant: "Shop", category: "fees", matching: 3, changing: 2 },
    ]);
    expect(overview.spending).toEqual([
      expect.objectContaining({ month: "2026-02", total: "$5.00" }),
    ]);
  });
});

describe("labelTransactions", () => {
  it("labels what it may and reports the rest in input order", async () => {
    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
    const result = await labelTransactions(dir, {
      labels: ["zz", "cafe", "mine", "agent", "toString", "bare", "constructor"].map((transactionId) => ({ transactionId, category: "health" as const })),
    });
    expect(result).toEqual({ labeled: 3, keptUserChoice: ["cafe", "mine"], unknownIds: ["zz", "toString"] });
    expect(await labels()).toEqual({
      mine: { category: "dining", setBy: "user" },
      agent: { category: "health", setBy: "agent" },
      bare: { category: "health", setBy: "agent" },
      constructor: { category: "health", setBy: "agent" },
    });
  });

  it("counts an unchanged label", async () => {
    const result = await labelTransactions(dir, { labels: [{ transactionId: "agent", category: "travel" }] });
    expect(result).toEqual({ labeled: 1, keptUserChoice: [], unknownIds: [] });
  });

  it("writes nothing when nothing can be labeled", async () => {
    await rm(join(dir, "labels.json"));
    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
    const result = await labelTransactions(dir, {
      labels: [{ transactionId: "cafe", category: "fees" }, { transactionId: "zz", category: "fees" }],
    });
    expect(result).toEqual({ labeled: 0, keptUserChoice: ["cafe"], unknownIds: ["zz"] });
    expect(await readdir(dir)).not.toContain("labels.json");
  });
});

describe("setUserLabel", () => {
  it("stores the user's label", async () => {
    await setUserLabel(dir, { transactionId: "agent", category: "fees" });
    expect((await labels()).agent).toEqual({ category: "fees", setBy: "user" });
    expect((await labels()).mine).toEqual({ category: "dining", setBy: "user" });
  });

  it("refuses an unknown id and writes nothing", async () => {
    const before = await text("labels.json");
    await refusal(setUserLabel(dir, { transactionId: "toString", category: "fees" }), 404, "That transaction no longer exists.");
    expect(await text("labels.json")).toBe(before);
  });

  it("keeps all of twenty parallel changes", async () => {
    const many = Array.from({ length: 20 }, (_, i) => tx(`p${i}`, null, "2026-03-01"));
    await writeTransactions(dir, "2026-03", many);
    await Promise.all(many.map((t) => setUserLabel(dir, { transactionId: t.id, category: "fees" })));
    const stored = await labels();
    for (const t of many) expect(stored[t.id]).toEqual({ category: "fees", setBy: "user" });
  });

  it("goes on after a failed change", async () => {
    const first = setUserLabel(dir, { transactionId: "zz", category: "fees" });
    const second = setUserLabel(dir, { transactionId: "bare", category: "fees" });
    await expect(first).rejects.toThrow("That transaction no longer exists.");
    await second;
    expect((await labels()).bare).toEqual({ category: "fees", setBy: "user" });
  });
});

describe("proposeRule", () => {
  it("saves a proposal that changes no category", async () => {
    const before = await categories();
    const result = await proposeRule(dir, { merchant: "Shop", category: "shopping" });
    expect(result).toEqual({
      status: "waiting for the user's approval",
      proposalId: expect.stringMatching(UUID),
      matchingTransactions: 3,
      changingTransactions: 2,
    });
    expect(await listRuleProposals(dir)).toEqual([
      { id: result.proposalId, proposal: { kind: "rule", merchant: "Shop", category: "shopping" } },
    ]);
    expect(await categories()).toEqual(before);
    expect(await rules()).toEqual({});
  });

  it("refuses a merchant no transaction has", async () => {
    for (const merchant of ["shop", "constructor", "Nobody"]) {
      await refusal(proposeRule(dir, { merchant, category: "fees" }), 400, NO_MATCH);
    }
    expect(await listRuleProposals(dir)).toEqual([]);
  });

  it("refuses a rule that exists but allows another category", async () => {
    await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
    await refusal(proposeRule(dir, { merchant: "Shop", category: "shopping" }), 400, "That rule already exists.");
    expect(await listRuleProposals(dir)).toEqual([]);
    expect((await proposeRule(dir, { merchant: "Shop", category: "fees" })).changingTransactions).toBe(2);
  });

  it("returns an identical waiting proposal as it is", async () => {
    const [a, b] = await Promise.all([
      proposeRule(dir, { merchant: "Shop", category: "fees" }),
      proposeRule(dir, { merchant: "Shop", category: "fees" }),
    ]);
    expect(b.proposalId).toBe(a.proposalId);
    expect(await listRuleProposals(dir)).toHaveLength(1);
  });

  it("replaces a proposal for the merchant under a new id", async () => {
    const other = await proposeRule(dir, { merchant: "Cafe", category: "dining" });
    const old = await proposeRule(dir, { merchant: "Shop", category: "fees" });
    const next = await proposeRule(dir, { merchant: "Shop", category: "shopping" });
    expect(next.proposalId).not.toBe(old.proposalId);
    expect((await listRuleProposals(dir)).map((p) => p.id).sort()).toEqual([other.proposalId, next.proposalId].sort());
    await refusal(approveRule(dir, old.proposalId), 404, NO_PROPOSAL);
    expect(await rules()).toEqual({});
  });
});

describe("approve, reject and remove", () => {
  it("applies an approved rule everywhere without touching labels, and removing restores", async () => {
    const labelsBefore = await text("labels.json");
    const categoriesBefore = await categories();
    await writeDataFile(dir, RULES_FILE, { Cafe: "dining" });
    const { proposalId } = await proposeRule(dir, { merchant: "Shop", category: "shopping" });
    await approveRule(dir, proposalId);
    expect(await rules()).toEqual({ Cafe: "dining", Shop: "shopping" });
    expect(await listRuleProposals(dir)).toEqual([]);

    await writeTransactions(dir, "2026-03", [tx("later", "Shop", "2026-03-01")]);
    expect(await categories()).toEqual({
      mine: "dining", agent: "shopping", bare: "shopping", later: "shopping", cafe: "dining", constructor: null,
    });
    const data = await readDataSet(dir);
    expect(accountsReport(data).accounts).toHaveLength(1);
    expect(transactionsReport(data, transactionsInput.parse({ category: "shopping" })).total).toBe(3);
    expect(moneyFlowReport(data, moneyFlowInput.parse({})).goesTo.groups[0]).toMatchObject({ category: "shopping", count: 3 });
    expect(await text("labels.json")).toBe(labelsBefore);

    await removeRule(dir, "Shop");
    await removeRule(dir, "Cafe");
    await rm(join(dir, "transactions", "2026-03.jsonl"));
    expect(await categories()).toEqual(categoriesBefore);
    expect(await rules()).toEqual({});
  });

  it("replaces the merchant's rule", async () => {
    await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
    const { proposalId } = await proposeRule(dir, { merchant: "Shop", category: "fees" });
    await approveRule(dir, proposalId);
    expect(await rules()).toEqual({ Shop: "fees" });
  });

  it("rejects a proposal and changes nothing else", async () => {
    const { proposalId } = await proposeRule(dir, { merchant: "Shop", category: "fees" });
    await rejectRule(dir, proposalId);
    expect(await listRuleProposals(dir)).toEqual([]);
    expect(await rules()).toEqual({});
    await refusal(rejectRule(dir, proposalId), 404, NO_PROPOSAL);
    await refusal(approveRule(dir, proposalId), 404, NO_PROPOSAL);
  });

  it.each(["../rules", "../labels", "..", "rules"])("refuses the id %j and touches no file", async (id) => {
    await writeDataFile(dir, RULES_FILE, { Shop: "shopping" });
    await mkdir(join(dir, "proposals"));
    const before = [(await readdir(dir, { recursive: true })).sort(), await text("rules.json"), await text("labels.json")];
    await refusal(approveRule(dir, id), 404, NO_PROPOSAL);
    await refusal(rejectRule(dir, id), 404, NO_PROPOSAL);
    expect([(await readdir(dir, { recursive: true })).sort(), await text("rules.json"), await text("labels.json")]).toEqual(before);
  });

  it("refuses to remove a rule that is not there", async () => {
    for (const merchant of ["Shop", "constructor"]) {
      await refusal(removeRule(dir, merchant), 404, "That rule no longer exists.");
    }
    expect(await readdir(dir)).not.toContain("rules.json");
  });
});

const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
const BAD_NAME = "A category needs 1 to 40 characters with a letter or number, and can't reuse a built-in name.";

describe("the user's own categories", () => {
  const categories_ = () => readDataFile(dir, CATEGORIES_FILE);

  it("creates them in order, also in parallel", async () => {
    await Promise.all([addCategory(dir, "  Kids "), addCategory(dir, "Hobbies")]);
    expect(await categories_()).toEqual(["Kids", "Hobbies"]);
    expect((await readOverview(dir)).categories).toEqual(["Kids", "Hobbies"]);
  });

  it("refuses bad, repeated and too many names, writing nothing", async () => {
    await refusal(addCategory(dir, "Dining"), 400, BAD_NAME);
    await refusal(addCategory(dir, "  "), 400, BAD_NAME);
    expect(await readdir(dir)).not.toContain("categories.json");
    await writeDataFile(dir, CATEGORIES_FILE, ["Kids"]);
    await refusal(addCategory(dir, "KIDS"), 400, "You already have that category.");
    const full = Array.from({ length: 50 }, (_, i) => `C${i}`);
    await writeDataFile(dir, CATEGORIES_FILE, full);
    await refusal(addCategory(dir, "One more"), 400, "You already have 50 categories, which is the most allowed.");
    expect(await categories_()).toEqual(full);
  });

  it("can be used by the user, the agent and rules, and counts as spending", async () => {
    await addCategory(dir, "Kids");
    await setUserLabel(dir, { transactionId: "bare", category: "Kids" });
    expect((await labelTransactions(dir, { labels: [{ transactionId: "cafe", category: "Kids" }] })).labeled).toBe(1);
    const { proposalId } = await proposeRule(dir, { merchant: "Shop", category: "Kids" });
    await approveRule(dir, proposalId);
    const overview = await readOverview(dir);
    expect(overview.spending[0]!.groups[0]).toMatchObject({ category: "Kids", count: 3 });
    expect(overview.cashFlow[0]!.outCents).toBe(500);
  });

  it("refuses a category that does not exist, writing nothing", async () => {
    const before = await text("labels.json");
    await refusal(setUserLabel(dir, { transactionId: "bare", category: "Kids" }), 400, NO_CATEGORY);
    await refusal(labelTransactions(dir, {
      labels: [{ transactionId: "cafe", category: "fees" }, { transactionId: "bare", category: "Kids" }],
    }), 400, NO_CATEGORY);
    await refusal(proposeRule(dir, { merchant: "Shop", category: "Kids" }), 400, NO_CATEGORY);
    expect(await text("labels.json")).toBe(before);
    expect(await listRuleProposals(dir)).toEqual([]);
  });
});

describe("a damaged categories.json", () => {
  const damaged = '["Kids","Hobbies","Pets",]';

  it.each([
    ["addCategory", () => addCategory(dir, "Gifts")],
    ["setUserLabel", () => setUserLabel(dir, { transactionId: "bare", category: "fees" })],
    ["labelTransactions", () => labelTransactions(dir, { labels: [{ transactionId: "bare", category: "fees" }] })],
    ["proposeRule", () => proposeRule(dir, { merchant: "Shop", category: "fees" })],
  ])("makes %s fail and write nothing", async (_name, change) => {
    await writeFile(join(dir, "categories.json"), damaged);
    const before = await text("labels.json");
    await expect(change()).rejects.toThrow(new DataFileError("categories.json is damaged: not valid JSON"));
    expect(await text("categories.json")).toBe(damaged);
    expect(await text("labels.json")).toBe(before);
    expect(await listRuleProposals(dir)).toEqual([]);
  });

  it("passes other read errors through", async () => {
    await mkdir(join(dir, "categories.json"));
    await expect(addCategory(dir, "Gifts")).rejects.toMatchObject({ code: "EISDIR" });
  });
});
