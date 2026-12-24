target: packages/server/src/plans.ts
markers: propose-goal, approve-budget, approve-goal

## Functions

Keep each doc comment in the file. Current code:

```ts
// FACTORY:BEGIN propose-goal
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
    if (Object.hasOwn(goals, input.name) && goals[input.name].targetCents === targetCents && goals[input.name].targetDate === targetDate) {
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
        ...proposals
          .filter((p) => p.proposal.kind === "goal")
          .map((p) => p.proposal.name),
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
export function approveBudget(dir: string, input: ApproveBudgetInput): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === input.id && p.proposal.kind === "budget",
    );

    if (!found) {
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
export function approveGoal(dir: string, input: ApproveGoalInput, today: string = localDate(new Date())): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === input.id && p.proposal.kind === "goal",
    );

    if (!found) {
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
```

## Failures

Tests pass, but `tsc` (strict, noUncheckedIndexedAccess) fails:
- propose-goal: `goals[input.name]` is possibly undefined; `p.proposal.name` does not exist on the rule type after `.filter(...)`.
- approve-budget: `found.proposal.category` does not exist on the goal type.
- approve-goal: `found.proposal.name` does not exist on the rule type.

## Diagnosis and fixes

A boolean check inside find/filter does not narrow the union.
1. propose-goal: `const old = Object.hasOwn(goals, input.name) ? goals[input.name] : undefined;` and test `old && old.targetCents === ... && old.targetDate === ...`. Collect names with `proposals.flatMap((p) => (p.proposal.kind === "goal" ? [p.proposal.name] : []))`.
2. approve-budget and approve-goal: after finding by id, write `if (!found || found.proposal.kind !== "budget") { throw ... }` (and "goal" in approve-goal). Then TypeScript knows the type of found.proposal.
Change nothing else.

## Context

Everything needed is shown above; do not read other files.

## Tests

packages/server/src/plans.test.ts

## Constraints

Only the imports already in the file. No new functions at module level.
