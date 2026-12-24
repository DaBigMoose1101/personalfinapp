target: packages/shared/src/reports.ts
markers: cost-cuts-report

## Functions
```ts
// FACTORY:BEGIN cost-cuts-report
/**
 * costCuts(data) for the agent, with exactly the keys asOf, months, cuts, total, unlabeled and
 * assumptions, in that order. asOf is copied; months and assumptions are copies; totalCents ->
 * total and unlabeledCents -> unlabeled, as formatCents text. Each cut, in order, is
 * { kind, category, current, target, saving, lowestMonth } (currentCents -> current, targetCents
 * -> target, savingCents -> saving, as formatCents text), plus untrusted: { name } only when
 * kind is "subscription" (the other kinds have no `untrusted` key at all). No *Cents key and no
 * name outside `untrusted`. Changes none of its inputs.
 */
export function costCutsReport(data: DataSet): CostCutsReport {
  throw new Error("not implemented");
}
// FACTORY:END cost-cuts-report

```

## Context
- `costCuts(data): CostCuts` from ./cost-cuts.ts (already imported); types CostCut, CostCuts there.
- CostCutsReport type is in the target file, above MAX_CHOICE_MERCHANTS.
- `formatCents(cents)` is already imported. spendingLimitReport in this file is a similar function.

## Tests
packages/shared/src/cost-cuts-report.test.ts

## Constraints
Only existing imports. No new functions. Key order as in the doc comment. Non-subscription cuts must have no `untrusted` key at all (not `untrusted: undefined`).
