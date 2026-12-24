target: packages/server/src/overview.ts
markers: read-plans

## Functions

Keep the doc comment in the file. Current code:

```ts
// FACTORY:BEGIN read-plans
export async function readPlans(
  dir: string,
  data: DataSet,
  month: string | null,
): Promise<Pick<Overview, "budgets" | "goals" | "budgetProposals" | "goalProposals">> {
  const budgetsFile = await readDataFile(dir, BUDGETS_FILE);
  const goalsFile = await readDataFile(dir, GOALS_FILE);
  const proposals = await listProposals(dir);

  const spent = spentByCategory(data, month);

  const budgets: Overview["budgets"] = Object.keys(budgetsFile)
    .map(category => ({
      category,
      limitCents: budgetsFile[category],
      spentCents: spent.get(category) ?? 0,
    }))
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));

  const goals: Overview["goals"] = Object.keys(goalsFile)
    .map(name => ({
      name,
      targetCents: goalsFile[name].targetCents,
      targetDate: goalsFile[name].targetDate,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const budgetProposals: Overview["budgetProposals"] = proposals
    .filter(({ proposal }) => proposal.kind === "budget")
    .map(({ id, proposal }) => ({
      id,
      category: proposal.category,
      limitCents: proposal.limitCents,
      spentCents: spent.get(proposal.category) ?? 0,
      currentLimitCents: Object.hasOwn(budgetsFile, proposal.category)
        ? budgetsFile[proposal.category]
        : null,
    }))
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));

  const goalProposals: Overview["goalProposals"] = proposals
    .filter(({ proposal }) => proposal.kind === "goal")
    .map(({ id, proposal }) => ({
      id,
      name: proposal.name,
      targetCents: proposal.targetCents,
      targetDate: proposal.targetDate,
      current: Object.hasOwn(goalsFile, proposal.name)
        ? { targetCents: goalsFile[proposal.name].targetCents, targetDate: goalsFile[proposal.name].targetDate }
        : null,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  return { budgets, goals, budgetProposals, goalProposals };
}
// FACTORY:END read-plans
```

## Failures

Tests pass, but `tsc` (strict, noUncheckedIndexedAccess) fails:
- budgets `limitCents` is `number | undefined`; `goalsFile[name]` is possibly undefined; `currentLimitCents` may be undefined;
- after `.filter(({ proposal }) => proposal.kind === "budget")` TypeScript does not narrow the union, so `proposal.category` does not exist on the goal type.

## Diagnosis and fixes

1. Build budgets and goals from `Object.entries(budgetsFile)` / `Object.entries(goalsFile)`, so values are not possibly undefined.
2. Build the two proposal lists with `.flatMap(({ id, proposal }) => proposal.kind === "budget" ? [{ ... }] : [])` (same for "goal"), which narrows the type.
3. For current values: `Object.hasOwn(budgetsFile, k) ? budgetsFile[k]! : null`, and for goals take `const old = Object.hasOwn(goalsFile, k) ? goalsFile[k] : undefined;` then `current: old ? { targetCents: old.targetCents, targetDate: old.targetDate } : null`.
Keep the sorting and keys the same.

## Context

Everything needed is shown above; do not read other files.

## Tests

packages/server/src/plans.test.ts (describe "the overview's plans")

## Constraints

Only the imports already in the file. No new functions at module level.
