target: packages/server/src/plans.ts
markers: propose-goal

## Functions

```ts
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

Do NOT read any file; everything needed is here. Already imported: enqueue, ChangeError, NO_CATEGORY, CATEGORIES, MAX_GOALS, parseDollars, randomUUID, localDate, readDataFile, listProposals, writeProposal, deleteProposal, CATEGORIES_FILE, BUDGETS_FILE, GOALS_FILE.

```ts
enqueue<T>(task: () => Promise<T>): Promise<T>
new ChangeError(status: 400 | 404, message: string)
readDataFile(dir, CATEGORIES_FILE): Promise<string[]>   // the user's own; CATEGORIES are the built-in ones
readDataFile(dir, BUDGETS_FILE): Promise<Record<string, number>>
readDataFile(dir, GOALS_FILE): Promise<Record<string, { targetCents: number; targetDate: string | null }>>
listProposals(dir): Promise<{ id: string; proposal: Proposal }[]>
writeProposal(dir, id: string, proposal: Proposal): Promise<void>
deleteProposal(dir, id: string): Promise<void>
// Proposal: { kind: "budget"; category; limitCents } | { kind: "goal"; name; targetCents; targetDate } | { kind: "rule"; merchant; category }
```

- proposeRule in packages/server/src/labeling.ts is the model for both (category check, enqueue, ChangeError, write new then delete old).
- Constants (WAITING, BUDGET_EXISTS, ...) are at the top of this file; MAX_GOALS, NO_CATEGORY are imported.
- listProposals returns { id, proposal }[]; proposal.kind is "rule" | "budget" | "goal" (packages/shared/src/schemas.ts).
- The status type is the literal "waiting for the user's approval".

## Tests

packages/server/src/plans.test.ts (describe "proposeBudget", "proposeGoal")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
