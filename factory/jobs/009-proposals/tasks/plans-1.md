target: packages/server/src/plans.ts
markers: propose-budget, propose-goal

## Functions

```ts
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END propose-goal
```

## Context

- proposeRule in packages/server/src/labeling.ts is the model for both (category check, enqueue, ChangeError, write new then delete old).
- Constants (WAITING, BUDGET_EXISTS, ...) are at the top of this file; MAX_GOALS, NO_CATEGORY are imported.
- listProposals returns { id, proposal }[]; proposal.kind is "rule" | "budget" | "goal" (packages/shared/src/schemas.ts).
- The status type is the literal "waiting for the user's approval".

## Tests

packages/server/src/plans.test.ts (describe "proposeBudget", "proposeGoal")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
