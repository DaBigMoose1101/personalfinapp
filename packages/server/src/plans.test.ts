// AC3 to AC7: budgets, goals and their suggestions.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatCents } from "@finapp/shared/money";
import { spentByCategory } from "@finapp/shared/plans";
import { spendingByMonth } from "@finapp/shared/reports";
import type { Transaction } from "@finapp/shared/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { approveRule, ChangeError, NO_CATEGORY, NO_PROPOSAL, proposeRule, rejectRule } from "./labeling.ts";
import { readOverview, readPlans, readDataSet } from "./overview.ts";
import {
  approveBudget, approveGoal, plansReport, proposeBudget, proposeGoal, rejectPlan, removeBudget, removeGoal,
} from "./plans.ts";
import { generateSampleData } from "./sample.ts";
import {
  ACCOUNTS_FILE, BUDGETS_FILE, DataFileError, GOALS_FILE, LABELS_FILE, listProposals, listRuleProposals, readDataFile,
  writeDataFile, writeProposal, writeTransactions,
} from "./storage.ts";

const TODAY = "2026-12-22";
const PAST_DATE = "The target date must be in the future.";
const TOO_MANY = "There are already 20 goals, counting suggestions, which is the most allowed.";
const WAITING = "waiting for the user's approval";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UNKNOWN = "99999999-9999-4999-8999-999999999999";

let dir: string;
const tx = (id: string, amountCents: number, date = "2026-12-05"): Transaction => ({
  id, accountId: "a1", date, amountCents, description: id, merchant: "Shop", pending: false, pendingTransactionId: null,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "finapp-plans-"));
  await writeDataFile(dir, ACCOUNTS_FILE, [
    { id: "a1", name: "Checking", institution: "Test Bank", type: "checking", balanceCents: 500, creditLimitCents: null },
  ]);
  await writeTransactions(dir, "2026-11", [tx("old", -9999, "2026-11-05")]);
  await writeTransactions(dir, "2026-12", [tx("food", -12000), tx("trip", -700), tx("bare", -100)]);
  await writeDataFile(dir, LABELS_FILE, {
    old: { category: "dining", setBy: "user" },
    food: { category: "dining", setBy: "user" },
    trip: { category: "travel", setBy: "agent" },
  });
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Every file's name and text, to show that nothing was written or deleted. */
async function snapshot() {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (name) => [name, await readFile(name, "utf8")]));
}

async function refusal(promise: Promise<unknown>, status: number, message: string) {
  const before = await snapshot();
  const error = await promise.then(() => null, (e: unknown) => e);
  expect(error).toBeInstanceOf(ChangeError);
  expect(error).toMatchObject({ status, message });
  expect(await snapshot()).toEqual(before);
}

const budgets = () => readDataFile(dir, BUDGETS_FILE);
const goals = () => readDataFile(dir, GOALS_FILE);
const waiting = async () => (await listProposals(dir)).map((p) => p.proposal);
const budget = (category: string, monthlyLimit: string) => proposeBudget(dir, { category, monthlyLimit });
const goal = (name: string, targetAmount: string, targetDate?: string) =>
  proposeGoal(dir, { name, targetAmount, targetDate }, TODAY);

describe("proposeBudget", () => {
  it("saves a suggestion that changes no plan", async () => {
    const result = await budget("dining", "$450");
    expect(result).toEqual({ status: WAITING, proposalId: expect.stringMatching(UUID) });
    expect(await listProposals(dir)).toEqual([
      { id: result.proposalId, proposal: { kind: "budget", category: "dining", limitCents: 45000 } },
    ]);
    expect(await readdir(dir)).not.toContain("budgets.json");
  });

  it("refuses an unknown category first, then the budget that exists", async () => {
    await writeDataFile(dir, BUDGETS_FILE, { dining: 40000, Kids: 100 });
    await refusal(budget("Kids", "1.00"), 400, NO_CATEGORY);
    await refusal(budget("dining", "400.00"), 400, "That budget already exists.");
    await budget("dining", "401");
    expect(await budgets()).toEqual({ dining: 40000, Kids: 100 });
  });

  it("accepts the user's own category", async () => {
    await writeFile(join(dir, "categories.json"), '["Kids"]');
    await budget("Kids", "5");
    expect(await waiting()).toEqual([{ kind: "budget", category: "Kids", limitCents: 500 }]);
  });

  it("returns an identical waiting suggestion, and replaces one for the same category only", async () => {
    await budget("travel", "100");
    await goal("dining", "100");
    const rule = await proposeRule(dir, { merchant: "Shop", category: "dining" });
    const first = await budget("dining", "450");
    const before = await snapshot();
    expect(await budget("dining", "450.00")).toEqual(first);
    expect(await snapshot()).toEqual(before);
    const next = await budget("dining", "500");
    expect(next.proposalId).not.toBe(first.proposalId);
    const ids = (await listProposals(dir)).map((p) => p.id);
    expect(ids).toContain(next.proposalId);
    expect(ids).toContain(rule.proposalId);
    expect(ids).not.toContain(first.proposalId);
    expect(ids).toHaveLength(4);
  });
});

describe("proposeGoal", () => {
  it("saves a suggestion with and without a date and changes no plan", async () => {
    const result = await goal("Vacation", "5,000", "2027-06-01");
    expect(result).toEqual({ status: WAITING, proposalId: expect.stringMatching(UUID) });
    await goal("Car", "1");
    expect((await waiting()).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))).toEqual([
      { kind: "goal", name: "Car", targetCents: 100, targetDate: null },
      { kind: "goal", name: "Vacation", targetCents: 500000, targetDate: "2027-06-01" },
    ]);
    expect(await readdir(dir)).not.toContain("goals.json");
  });

  it("refuses a date that is not in the future, then the goal that exists", async () => {
    await writeDataFile(dir, GOALS_FILE, { Vacation: { targetCents: 100, targetDate: "2020-01-01" } });
    for (const date of [TODAY, "2020-01-01"]) await refusal(goal("Vacation", "1", date), 400, PAST_DATE);
    await writeDataFile(dir, GOALS_FILE, { Vacation: { targetCents: 100, targetDate: "2027-01-01" }, Car: { targetCents: 100, targetDate: null } });
    await refusal(goal("Vacation", "1", "2027-01-01"), 400, "That goal already exists.");
    await refusal(goal("Car", "1.00"), 400, "That goal already exists.");
    await goal("Vacation", "1");
    await goal("Car", "1", "2026-12-23");
    expect(await waiting()).toHaveLength(2);
  });

  it("uses today's date by default", async () => {
    await refusal(proposeGoal(dir, { name: "A", targetAmount: "1", targetDate: "2000-01-01" }), 400, PAST_DATE);
    await proposeGoal(dir, { name: "A", targetAmount: "1", targetDate: "2099-01-01" });
    expect(await waiting()).toHaveLength(1);
  });

  it("returns an identical waiting suggestion, and replaces one with the same name only", async () => {
    await goal("Car", "10");
    await budget("dining", "1");
    const first = await goal("Trip", "10", "2027-01-01");
    const before = await snapshot();
    expect(await goal("Trip", "10.00", "2027-01-01")).toEqual(first);
    expect(await snapshot()).toEqual(before);
    const next = await goal("Trip", "10");
    expect(next.proposalId).not.toBe(first.proposalId);
    const ids = (await listProposals(dir)).map((p) => p.id);
    expect(ids).toHaveLength(3);
    expect(ids).not.toContain(first.proposalId);
  });

  it("caps the distinct names of goals and suggestions at 20", async () => {
    const approved = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`A${i}`, { targetCents: 1, targetDate: null }]));
    await writeDataFile(dir, GOALS_FILE, approved);
    for (let i = 0; i < 10; i++) await goal(`W${i}`, "1");
    await refusal(goal("New", "1"), 400, TOO_MANY);
    await goal("W3", "2");
    await goal("A3", "2");
    await goal("W3", "3");
    await refusal(goal("constructor", "1"), 400, TOO_MANY);
  });

  it("leaves exactly 20 suggestions after thirty at once", async () => {
    const results = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => goal(`G${i}`, "1")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(20);
    for (const r of results) if (r.status === "rejected") expect(r.reason).toMatchObject({ status: 400, message: TOO_MANY });
    expect(await listProposals(dir)).toHaveLength(20);
  });
});

describe("approve, reject and remove", () => {
  it("approves a budget unchanged and with edits, keeping the others", async () => {
    await writeDataFile(dir, BUDGETS_FILE, { dining: 100, travel: 200 });
    const first = await budget("dining", "450");
    await approveBudget(dir, { id: first.proposalId, monthlyLimit: "450.00" });
    expect(await budgets()).toEqual({ dining: 45000, travel: 200 });
    const second = await budget("health", "10");
    await approveBudget(dir, { id: second.proposalId, monthlyLimit: "$1,234.56" });
    expect(await budgets()).toEqual({ dining: 45000, travel: 200, health: 123456 });
    expect(await listProposals(dir)).toEqual([]);
  });

  it("approves a goal with the input's amount and date", async () => {
    await writeDataFile(dir, GOALS_FILE, { Car: { targetCents: 1, targetDate: null }, Trip: { targetCents: 2, targetDate: null } });
    const first = await goal("Trip", "5000", "2027-06-01");
    await approveGoal(dir, { id: first.proposalId, targetAmount: "4,000", targetDate: null }, TODAY);
    expect(await goals()).toEqual({ Car: { targetCents: 1, targetDate: null }, Trip: { targetCents: 400000, targetDate: null } });
    const second = await goal("constructor", "5");
    await approveGoal(dir, { id: second.proposalId, targetAmount: "5", targetDate: "2027-01-01" }, TODAY);
    expect((await goals())["constructor"]).toEqual({ targetCents: 500, targetDate: "2027-01-01" });
    expect(await listProposals(dir)).toEqual([]);
  });

  it("refuses a past date and keeps the suggestion", async () => {
    const { proposalId } = await goal("Trip", "5");
    await refusal(approveGoal(dir, { id: proposalId, targetAmount: "5", targetDate: TODAY }, TODAY), 400, PAST_DATE);
    await refusal(approveGoal(dir, { id: proposalId, targetAmount: "5", targetDate: "2000-01-01" }), 400, PAST_DATE);
    expect(await waiting()).toHaveLength(1);
  });

  it("rejects either kind and changes nothing else", async () => {
    const a = await budget("dining", "1");
    const b = await goal("Trip", "1");
    await rejectPlan(dir, a.proposalId);
    await rejectPlan(dir, b.proposalId);
    expect(await listProposals(dir)).toEqual([]);
    expect((await readdir(dir)).filter((n) => n === "budgets.json" || n === "goals.json")).toEqual([]);
    await refusal(rejectPlan(dir, a.proposalId), 404, NO_PROPOSAL);
  });

  it("removes a budget and a goal, or says there is none", async () => {
    await refusal(removeBudget(dir, "dining"), 404, "That budget no longer exists.");
    await refusal(removeGoal(dir, "constructor"), 404, "That goal no longer exists.");
    await writeDataFile(dir, BUDGETS_FILE, { dining: 100, travel: 200 });
    await writeDataFile(dir, GOALS_FILE, { Car: { targetCents: 1, targetDate: null }, Trip: { targetCents: 2, targetDate: null } });
    await removeBudget(dir, "dining");
    await removeGoal(dir, "Car");
    expect(await budgets()).toEqual({ travel: 200 });
    expect(await goals()).toEqual({ Trip: { targetCents: 2, targetDate: null } });
  });

  it("refuses an id of the wrong kind, an unknown one and a path, touching no file", async () => {
    await writeFile(join(dir, "rules.json"), "{}");
    const b = await budget("dining", "1");
    const g = await goal("Trip", "1");
    const r = await proposeRule(dir, { merchant: "Shop", category: "dining" });
    const approveB = (id: string) => approveBudget(dir, { id, monthlyLimit: "1" });
    const approveG = (id: string) => approveGoal(dir, { id, targetAmount: "1", targetDate: null }, TODAY);
    for (const id of [UNKNOWN, "../rules", "rules"]) {
      await refusal(approveB(id), 404, NO_PROPOSAL);
      await refusal(approveG(id), 404, NO_PROPOSAL);
      await refusal(rejectPlan(dir, id), 404, NO_PROPOSAL);
    }
    for (const id of [g.proposalId, r.proposalId]) await refusal(approveB(id), 404, NO_PROPOSAL);
    for (const id of [b.proposalId, r.proposalId]) await refusal(approveG(id), 404, NO_PROPOSAL);
    await refusal(rejectPlan(dir, r.proposalId), 404, NO_PROPOSAL);
    for (const id of [b.proposalId, g.proposalId]) {
      await refusal(approveRule(dir, id), 404, NO_PROPOSAL);
      await refusal(rejectRule(dir, id), 404, NO_PROPOSAL);
    }
  });

  it("leaves rule suggestions working beside the others", async () => {
    await budget("dining", "1");
    await goal("Shop", "1");
    const r = await proposeRule(dir, { merchant: "Shop", category: "dining" });
    expect((await listRuleProposals(dir)).map((p) => p.id)).toEqual([r.proposalId]);
    expect((await readOverview(dir)).ruleProposals).toHaveLength(1);
    await approveRule(dir, r.proposalId);
    expect((await waiting()).map((p) => p.kind).sort()).toEqual(["budget", "goal"]);
  });
});

async function makePlans() {
  await writeDataFile(dir, BUDGETS_FILE, { travel: 500, dining: 40000, Zoo: 1 });
  await writeDataFile(dir, GOALS_FILE, { car: { targetCents: 100, targetDate: null }, Trip: { targetCents: 400000, targetDate: "2027-06-01" } });
  const id = (n: number) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
  await writeProposal(dir, id(1), { kind: "budget", category: "travel", limitCents: 900 });
  await writeProposal(dir, id(2), { kind: "budget", category: "dining", limitCents: 45000 });
  await writeProposal(dir, id(3), { kind: "goal", name: "car", targetCents: 200, targetDate: "2027-01-01" });
  await writeProposal(dir, id(4), { kind: "goal", name: "Boat", targetCents: 300, targetDate: null });
  await writeProposal(dir, id(5), { kind: "rule", merchant: "Shop", category: "dining" });
  return id;
}

describe("the overview's plans", () => {
  it("lists them in plain order with the newest month's spending and what they replace", async () => {
    const id = await makePlans();
    const expected = {
      budgets: [
        { category: "Zoo", limitCents: 1, spentCents: 0 },
        { category: "dining", limitCents: 40000, spentCents: 12000 },
        { category: "travel", limitCents: 500, spentCents: 700 },
      ],
      goals: [
        { name: "Trip", targetCents: 400000, targetDate: "2027-06-01" },
        { name: "car", targetCents: 100, targetDate: null },
      ],
      budgetProposals: [
        { id: id(2), category: "dining", limitCents: 45000, spentCents: 12000, currentLimitCents: 40000 },
        { id: id(1), category: "travel", limitCents: 900, spentCents: 700, currentLimitCents: 500 },
      ],
      goalProposals: [
        { id: id(4), name: "Boat", targetCents: 300, targetDate: null, current: null },
        { id: id(3), name: "car", targetCents: 200, targetDate: "2027-01-01", current: { targetCents: 100, targetDate: null } },
      ],
    };
    expect(await readPlans(dir, await readDataSet(dir), "2026-12")).toStrictEqual(expected);
    const overview = await readOverview(dir);
    expect(overview).toMatchObject(expected);
    expect(overview.ruleProposals).toHaveLength(1);
    const none = await readPlans(dir, await readDataSet(dir), null);
    expect(none.budgets.map((b) => b.spentCents)).toEqual([0, 0, 0]);
  });

  it("counts an approved rule's category as spent", async () => {
    await writeDataFile(dir, BUDGETS_FILE, { shopping: 100 });
    await writeFile(join(dir, "rules.json"), '{"Shop":"shopping"}');
    // The user's own label on "food" beats the rule; "trip" and "bare" follow it.
    expect((await readOverview(dir)).budgets).toEqual([{ category: "shopping", limitCents: 100, spentCents: 800 }]);
  });
});

describe("plansReport", () => {
  it("gives amounts as text and names as untrusted, with no ids, writing nothing", async () => {
    await makePlans();
    const before = await snapshot();
    expect(await plansReport(dir)).toStrictEqual({
      month: "2026-12",
      budgets: [
        { category: "Zoo", monthlyLimit: "$0.01", spent: "$0.00", left: "$0.01" },
        { category: "dining", monthlyLimit: "$400.00", spent: "$120.00", left: "$280.00" },
        { category: "travel", monthlyLimit: "$5.00", spent: "$7.00", left: "-$2.00" },
      ],
      goals: [
        { targetAmount: "$4,000.00", targetDate: "2027-06-01", untrusted: { name: "Trip" } },
        { targetAmount: "$1.00", targetDate: null, untrusted: { name: "car" } },
      ],
      waiting: {
        budgets: [{ category: "dining", monthlyLimit: "$450.00" }, { category: "travel", monthlyLimit: "$9.00" }],
        goals: [
          { targetAmount: "$3.00", targetDate: null, untrusted: { name: "Boat" } },
          { targetAmount: "$2.00", targetDate: "2027-01-01", untrusted: { name: "car" } },
        ],
      },
    });
    expect(await snapshot()).toEqual(before);
  });

  it("has a null month without data", async () => {
    const empty = join(dir, "empty");
    expect(await plansReport(empty)).toEqual({ month: null, budgets: [], goals: [], waiting: { budgets: [], goals: [] } });
    await expect(readdir(empty)).rejects.toThrow("ENOENT");
  });
});

describe("damaged files", () => {
  const bad = '{"SECRETMARKER":1,';
  it.each([
    ["budgets.json", () => proposeBudget(dir, { category: "dining", monthlyLimit: "1" })],
    ["budgets.json", () => removeBudget(dir, "dining")],
    ["budgets.json", () => plansReport(dir)],
    ["goals.json", () => proposeGoal(dir, { name: "A", targetAmount: "1" }, TODAY)],
    ["goals.json", () => removeGoal(dir, "A")],
    ["goals.json", () => readOverview(dir)],
    [`proposals/${UNKNOWN}.json`, () => rejectPlan(dir, UNKNOWN)],
    [`proposals/${UNKNOWN}.json`, () => proposeBudget(dir, { category: "dining", monthlyLimit: "1" })],
    [`proposals/${UNKNOWN}.json`, () => listRuleProposals(dir)],
  ])("name %s without its contents", async (name, run) => {
    await mkdir(join(dir, "proposals"));
    await writeFile(join(dir, name), bad);
    const before = await snapshot();
    const error = await (run() as Promise<unknown>).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(DataFileError);
    expect((error as Error).message).toBe(`${name} is damaged: not valid JSON`);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses a stored goal or budget that breaks the rules", async () => {
    await writeFile(join(dir, "budgets.json"), '{"income":1}');
    await expect(plansReport(dir)).rejects.toThrow("budgets.json is damaged: invalid value");
    await writeFile(join(dir, "budgets.json"), "{}");
    await writeFile(join(dir, "goals.json"), '{"SECRETMARKER":{"targetCents":0,"targetDate":null}}');
    const error = await plansReport(dir).then(() => null, (e: unknown) => e);
    expect(String(error)).toContain("goals.json is damaged");
    expect(String(error)).not.toContain("SECRETMARKER");
  });
});

describe("spentByCategory on the sample data", () => {
  it("equals the newest month of the spending report, without the unlabeled group", () => {
    const sample = generateSampleData("2026-12-22");
    const newest = spendingByMonth(sample)[0]!;
    const wanted = newest.groups.filter((g) => g.category !== null).map((g) => [g.category, g.amount]);
    const got = [...spentByCategory(sample, newest.month)].map(([c, cents]) => [c, formatCents(cents)]);
    expect(wanted.length).toBeGreaterThan(3);
    expect(got.sort()).toEqual(wanted.sort());
  });
});
