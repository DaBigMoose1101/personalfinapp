target: packages/server/src/overview.ts
markers: read-plans

## Functions

```ts
// FACTORY:BEGIN read-plans
/**
 * The budget and goal lists of an Overview, from BUDGETS_FILE, GOALS_FILE and listProposals(dir).
 * `data` holds effective labels and `month` is the newest month with data, or null.
 * - budgets: one { category, limitCents, spentCents } per entry of BUDGETS_FILE;
 * - goals: one { name, targetCents, targetDate } per entry of GOALS_FILE;
 * - budgetProposals: one { id, category, limitCents, spentCents, currentLimitCents } per proposal
 *   of kind "budget"; currentLimitCents is the approved limit of that category or null;
 * - goalProposals: one { id, name, targetCents, targetDate, current } per proposal of kind "goal";
 *   current is the approved { targetCents, targetDate } of that name or null.
 * spentCents is spentByCategory(data, month).get(category) ?? 0. Look records up with
 * Object.hasOwn. budgets and budgetProposals are sorted by category, goals and goalProposals by
 * name, with plain < (not localeCompare). Exactly those keys (no "kind"). Writes nothing; storage
 * errors pass through.
 */
export async function readPlans(
  dir: string,
  data: DataSet,
  month: string | null,
): Promise<Pick<Overview, "budgets" | "goals" | "budgetProposals" | "goalProposals">> {
  throw new Error("not implemented");
}
// FACTORY:END read-plans
```

## Context

Everything needed is here. Do NOT read any file (they are large and overflow your context); write the function directly.

Already imported in the file: spentByCategory, BUDGETS_FILE, GOALS_FILE, listProposals, readDataFile, type DataSet, type Overview.

```ts
spentByCategory(data: DataSet, month: string | null): Map<string, number>
readDataFile(dir, BUDGETS_FILE): Promise<Record<string, number>>                                  // category -> cents
readDataFile(dir, GOALS_FILE): Promise<Record<string, { targetCents: number; targetDate: string | null }>>  // by name
listProposals(dir): Promise<{ id: string; proposal: Proposal }[]>
type Proposal =
  | { kind: "rule"; merchant: string; category: string }
  | { kind: "budget"; category: string; limitCents: number }
  | { kind: "goal"; name: string; targetCents: number; targetDate: string | null };
// Overview["budgets"]: { category, limitCents, spentCents }[]
// Overview["goals"]: { name, targetCents, targetDate }[]
// Overview["budgetProposals"]: { id, category, limitCents, spentCents, currentLimitCents: number | null }[]
// Overview["goalProposals"]: { id, name, targetCents, targetDate, current: { targetCents, targetDate } | null }[]
```

## Tests

packages/server/src/plans.test.ts (describe "the overview's plans")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
