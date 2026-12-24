// Every change to budgets, goals and their proposals, and the agent's report of them. The changes
// run through the one queue (enqueue); expected failures throw ChangeError with nothing written.
import { randomUUID } from "node:crypto";
import type { ApproveBudgetInput, ApproveGoalInput, ProposeBudgetInput, ProposeGoalInput } from "@finapp/shared/agent-inputs";
import { CATEGORIES } from "@finapp/shared/categories";
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { formatCents, parseDollars } from "@finapp/shared/money";
import { MAX_GOALS } from "@finapp/shared/plans";
import type { Category, Goal } from "@finapp/shared/schemas";
import { ChangeError, NO_CATEGORY, NO_PROPOSAL } from "./labeling.ts";
import { readDataSet, readPlans } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { localDate } from "./sample.ts";
import {
  BUDGETS_FILE,
  CATEGORIES_FILE,
  deleteProposal,
  GOALS_FILE,
  listProposals,
  readDataFile,
  writeDataFile,
  writeProposal,
} from "./storage.ts";

const WAITING = "waiting for the user's approval";
const BUDGET_EXISTS = "That budget already exists.";
const GOAL_EXISTS = "That goal already exists.";
const PAST_DATE = "The target date must be in the future.";
const TOO_MANY_GOALS = "There are already 20 goals, counting suggestions, which is the most allowed.";
const NO_BUDGET = "That budget no longer exists.";
const NO_GOAL = "That goal no longer exists.";

/** What get_plans returns. Amounts are formatCents text. */
export type PlansReport = {
  month: string | null;
  budgets: { category: Category; monthlyLimit: string; spent: string; left: string }[];
  goals: { targetAmount: string; targetDate: string | null; untrusted: { name: string } }[];
  waiting: {
    budgets: { category: Category; monthlyLimit: string }[];
    goals: { targetAmount: string; targetDate: string | null; untrusted: { name: string } }[];
  };
};

// FACTORY:BEGIN propose-budget
/**
 * Saves a suggested budget, inside enqueue. input.monthlyLimit is dollar text already validated:
 * limitCents = parseDollars(input.monthlyLimit)!. It never writes BUDGETS_FILE. In this order:
 * - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;
 * - BUDGETS_FILE has this category (Object.hasOwn) with this limit: ChangeError 400 BUDGET_EXISTS;
 * - a waiting budget proposal (listProposals, kind "budget") has this category and limit: resolve
 *   with its id, writing nothing;
 * - else write { kind: "budget", category, limitCents } under randomUUID() with writeProposal,
 *   and only then delete every other waiting budget proposal for that category.
 * Resolves to { status: WAITING, proposalId }.
 */
export function proposeBudget(dir: string, input: ProposeBudgetInput): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
  return enqueue(async () => {
    const limitCents = parseDollars(input.monthlyLimit)!;

    // Validate category
    const customCategories = await readDataFile(dir, CATEGORIES_FILE);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
    if (!allCategories.includes(input.category)) {
      throw new ChangeError(400, NO_CATEGORY);
    }

    // Check if budget already exists with same limit
    const budgets = await readDataFile(dir, BUDGETS_FILE);
    if (Object.hasOwn(budgets, input.category) && budgets[input.category] === limitCents) {
      throw new ChangeError(400, BUDGET_EXISTS);
    }

    // Check for existing waiting proposal with same category and limit
    const proposals = await listProposals(dir);
    const existing = proposals.find(
      (p) =>
        p.proposal.kind === "budget" &&
        p.proposal.category === input.category &&
        p.proposal.limitCents === limitCents,
    );

    if (existing) {
      return { status: WAITING, proposalId: existing.id };
    }

    // Write new proposal
    const proposalId = randomUUID();
    await writeProposal(dir, proposalId, {
      kind: "budget",
      category: input.category,
      limitCents,
    });

    // Delete other waiting budget proposals for this category
    for (const p of proposals) {
      if (p.proposal.kind === "budget" && p.proposal.category === input.category) {
        await deleteProposal(dir, p.id);
      }
    }

    return { status: WAITING, proposalId };
  });
}
// FACTORY:END propose-budget

// FACTORY:BEGIN propose-goal
/**
 * Saves a suggested goal, inside enqueue. targetCents = parseDollars(input.targetAmount)!, and an
 * omitted input.targetDate is stored as null. It never writes GOALS_FILE. In this order:
 * - a targetDate is given and is <= today (plain string comparison): ChangeError 400 PAST_DATE;
 * - GOALS_FILE has this name (Object.hasOwn) with this amount and date: 400 GOAL_EXISTS;
 * - a waiting goal proposal has this name, amount and date: resolve with its id, write nothing;
 * - the name is new (not in GOALS_FILE and in no waiting goal proposal) and the distinct names of
 *   approved goals and waiting goal proposals together already number MAX_GOALS or more: 400
 *   TOO_MANY_GOALS;
 * - else write { kind: "goal", name, targetCents, targetDate } under randomUUID() with
 *   writeProposal, and only then delete every other waiting goal proposal with that name.
 * Resolves to { status: WAITING, proposalId }.
 */
export function proposeGoal(dir: string, input: ProposeGoalInput, today: string = localDate(new Date())): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
  return enqueue(async () => {
    const targetCents = parseDollars(input.targetAmount)!;
    const targetDate = input.targetDate ?? null;

    // 1. Past date check
    if (targetDate !== null && targetDate <= today) {
      throw new ChangeError(400, PAST_DATE);
    }

    // 2. Check if goal already exists in GOALS_FILE
    const goals = await readDataFile(dir, GOALS_FILE);
    const old = Object.hasOwn(goals, input.name) ? goals[input.name] : undefined;
    if (old && old.targetCents === targetCents && old.targetDate === targetDate) {
      throw new ChangeError(400, GOAL_EXISTS);
    }

    // 3. Check for existing waiting proposal
    const proposals = await listProposals(dir);
    const existing = proposals.find(
      (p) =>
        p.proposal.kind === "goal" &&
        p.proposal.name === input.name &&
        p.proposal.targetCents === targetCents &&
        p.proposal.targetDate === targetDate,
    );

    if (existing) {
      return { status: WAITING, proposalId: existing.id };
    }

    // 4. Check MAX_GOALS for new names
    const hasNameInGoals = Object.hasOwn(goals, input.name);
    const hasNameInProposals = proposals.some(
      (p) => p.proposal.kind === "goal" && p.proposal.name === input.name,
    );

    if (!hasNameInGoals && !hasNameInProposals) {
      const distinctNames = new Set([
        ...Object.keys(goals),
        ...proposals.flatMap((p) => (p.proposal.kind === "goal" ? [p.proposal.name] : [])),
      ]);

      if (distinctNames.size >= MAX_GOALS) {
        throw new ChangeError(400, TOO_MANY_GOALS);
      }
    }

    // 5. Write new proposal
    const proposalId = randomUUID();
    await writeProposal(dir, proposalId, {
      kind: "goal",
      name: input.name,
      targetCents,
      targetDate,
    });

    // Delete other waiting goal proposals with the same name
    for (const p of proposals) {
      if (p.proposal.kind === "goal" && p.proposal.name === input.name) {
        await deleteProposal(dir, p.id);
      }
    }

    return { status: WAITING, proposalId };
  });
}
// FACTORY:END propose-goal

// FACTORY:BEGIN approve-budget
/**
 * Inside enqueue: finds input.id among listProposals(dir) with kind "budget" (never build a path
 * from the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write BUDGETS_FILE with
 * the PROPOSAL's category set to parseDollars(input.monthlyLimit)! (added or replaced, the other
 * entries kept; build with Object.fromEntries), then delete the proposal.
 */
export function approveBudget(dir: string, input: ApproveBudgetInput): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === input.id && p.proposal.kind === "budget",
    );

    if (!found || found.proposal.kind !== "budget") {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const budgets = await readDataFile(dir, BUDGETS_FILE);
    const newBudgets: Record<string, number> = Object.fromEntries(
      Object.entries(budgets),
    );
    newBudgets[found.proposal.category] = parseDollars(input.monthlyLimit)!;

    await writeDataFile(dir, BUDGETS_FILE, newBudgets);
    await deleteProposal(dir, input.id);
  });
}
// FACTORY:END approve-budget

// FACTORY:BEGIN approve-goal
/**
 * Inside enqueue: finds input.id among listProposals(dir) with kind "goal"; not there:
 * ChangeError 404 NO_PROPOSAL. input.targetDate not null and <= today: 400 PAST_DATE (the
 * proposal stays). Else write GOALS_FILE with the PROPOSAL's name set to
 * { targetCents: parseDollars(input.targetAmount)!, targetDate: input.targetDate } (the input's
 * date, also when null; other entries kept; build with Object.fromEntries), then delete the
 * proposal.
 */
export function approveGoal(dir: string, input: ApproveGoalInput, today: string = localDate(new Date())): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === input.id && p.proposal.kind === "goal",
    );

    if (!found || found.proposal.kind !== "goal") {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    if (input.targetDate !== null && input.targetDate <= today) {
      throw new ChangeError(400, PAST_DATE);
    }

    const goals = await readDataFile(dir, GOALS_FILE);
    const newGoals: Record<string, Goal> = Object.fromEntries(
      Object.entries(goals),
    );
    newGoals[found.proposal.name] = {
      targetCents: parseDollars(input.targetAmount)!,
      targetDate: input.targetDate,
    };

    await writeDataFile(dir, GOALS_FILE, newGoals);
    await deleteProposal(dir, input.id);
  });
}
// FACTORY:END approve-goal

// FACTORY:BEGIN reject-plan
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "budget" or "goal" and deletes
 * that proposal, changing nothing else. Anything else (unknown, "../rules", a rule proposal's id):
 * ChangeError 404 NO_PROPOSAL, touching no file.
 */
export function rejectPlan(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) =>
        p.id === id &&
        (p.proposal.kind === "budget" || p.proposal.kind === "goal"),
    );

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    await deleteProposal(dir, id);
  });
}
// FACTORY:END reject-plan

// FACTORY:BEGIN remove-budget
/**
 * Inside enqueue: reads BUDGETS_FILE; not Object.hasOwn(budgets, category): ChangeError 404
 * NO_BUDGET. Else writes the budgets without it. Nothing else changes.
 */
export function removeBudget(dir: string, category: Category): Promise<void> {
  return enqueue(async () => {
    const budgets = await readDataFile(dir, BUDGETS_FILE);

    if (!Object.hasOwn(budgets, category)) {
      throw new ChangeError(404, NO_BUDGET);
    }

    const newBudgets: Record<string, number> = Object.fromEntries(
      Object.entries(budgets).filter(([key]) => key !== category),
    );

    await writeDataFile(dir, BUDGETS_FILE, newBudgets);
  });
}
// FACTORY:END remove-budget

// FACTORY:BEGIN remove-goal
/**
 * Inside enqueue: reads GOALS_FILE; not Object.hasOwn(goals, name): ChangeError 404 NO_GOAL.
 * Else writes the goals without it. Nothing else changes.
 */
export function removeGoal(dir: string, name: string): Promise<void> {
  return enqueue(async () => {
    const goals = await readDataFile(dir, GOALS_FILE);

    if (!Object.hasOwn(goals, name)) {
      throw new ChangeError(404, NO_GOAL);
    }

    const newGoals: Record<string, Goal> = Object.fromEntries(
      Object.entries(goals).filter(([key]) => key !== name),
    );

    await writeDataFile(dir, GOALS_FILE, newGoals);
  });
}
// FACTORY:END remove-goal

// FACTORY:BEGIN plans-report
/**
 * The plans for the agent. Read-only (no enqueue). data = readDataSet(dir); month =
 * monthlyCashFlow(data.accounts, data.transactions, data.labels)[0]?.month ?? null; the lists come
 * from readPlans(dir, data, month), which has them sorted. Exactly the keys of PlansReport:
 * budgets { category, monthlyLimit, spent, left } with left = limit - spent (negative when over);
 * goals { targetAmount, targetDate, untrusted: { name } }; waiting.budgets { category,
 * monthlyLimit } and waiting.goals like goals, from the proposals. No ids. Amounts are
 * formatCents text. Storage errors pass through.
 */
export async function plansReport(dir: string): Promise<PlansReport> {
  const data = await readDataSet(dir);
  const cashFlow = monthlyCashFlow(data.accounts, data.transactions, data.labels);
  const month = cashFlow[0]?.month ?? null;
  const plans = await readPlans(dir, data, month);

  return {
    month,
    budgets: plans.budgets.map((b) => ({
      category: b.category,
      monthlyLimit: formatCents(b.limitCents),
      spent: formatCents(b.spentCents),
      left: formatCents(b.limitCents - b.spentCents),
    })),
    goals: plans.goals.map((g) => ({
      targetAmount: formatCents(g.targetCents),
      targetDate: g.targetDate,
      untrusted: { name: g.name },
    })),
    waiting: {
      budgets: plans.budgetProposals.map((p) => ({
        category: p.category,
        monthlyLimit: formatCents(p.limitCents),
      })),
      goals: plans.goalProposals.map((p) => ({
        targetAmount: formatCents(p.targetCents),
        targetDate: p.targetDate,
        untrusted: { name: p.name },
      })),
    },
  };
}
// FACTORY:END plans-report
