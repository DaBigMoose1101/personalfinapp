target: packages/server/src/plans.ts
markers: approve-budget, approve-goal, reject-plan, remove-budget, remove-goal

## Functions

```ts
// FACTORY:BEGIN approve-budget
/**
 * Inside enqueue: finds input.id among listProposals(dir) with kind "budget" (never build a path
 * from the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write BUDGETS_FILE with
 * the PROPOSAL's category set to parseDollars(input.monthlyLimit)! (added or replaced, the other
 * entries kept; build with Object.fromEntries), then delete the proposal.
 */
export function approveBudget(dir: string, input: ApproveBudgetInput): Promise<void> {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END approve-goal

// FACTORY:BEGIN reject-plan
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "budget" or "goal" and deletes
 * that proposal, changing nothing else. Anything else (unknown, "../rules", a rule proposal's id):
 * ChangeError 404 NO_PROPOSAL, touching no file.
 */
export function rejectPlan(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END reject-plan

// FACTORY:BEGIN remove-budget
/**
 * Inside enqueue: reads BUDGETS_FILE; not Object.hasOwn(budgets, category): ChangeError 404
 * NO_BUDGET. Else writes the budgets without it. Nothing else changes.
 */
export function removeBudget(dir: string, category: Category): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END remove-budget

// FACTORY:BEGIN remove-goal
/**
 * Inside enqueue: reads GOALS_FILE; not Object.hasOwn(goals, name): ChangeError 404 NO_GOAL.
 * Else writes the goals without it. Nothing else changes.
 */
export function removeGoal(dir: string, name: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END remove-goal
```

## Context

- approveRule, rejectRule, removeRule in packages/server/src/labeling.ts are the models.
- Constants (PAST_DATE, NO_BUDGET, NO_GOAL) are at the top of this file.
- Look records up with Object.hasOwn and copy them with Object.fromEntries.

## Tests

packages/server/src/plans.test.ts (describe "approve, reject and remove")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
