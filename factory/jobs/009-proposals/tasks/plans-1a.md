target: packages/server/src/plans.ts
markers: propose-budget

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
