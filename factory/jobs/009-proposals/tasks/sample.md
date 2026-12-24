target: packages/server/src/sample.ts
markers: clear-plans

## Functions

```ts
// FACTORY:BEGIN clear-plans
/** Writes BUDGETS_FILE and GOALS_FILE of data set directory `dir` as {} with writeDataFile. */
async function clearPlans(dir: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END clear-plans
```

## Context

writeDataFile(dir, file, value); BUDGETS_FILE and GOALS_FILE are imported.

## Tests

packages/server/src/sample.test.ts (describe "writeSampleData")

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
