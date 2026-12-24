target: packages/server/src/sample.ts
markers: clear-debt-inputs

## Functions
```ts
// FACTORY:BEGIN clear-debt-inputs
/**
 * Writes DEBT_INPUTS_FILE of data set directory `dir` as DEBT_INPUTS_FILE.empty() with
 * writeDataFile (so a damaged file is replaced).
 */
async function clearDebtInputs(dir: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END clear-debt-inputs
```

## Context
- clearPlans in the same file is the pattern. writeDataFile and DEBT_INPUTS_FILE are already imported

## Tests
packages/server/src/debt-sample.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
