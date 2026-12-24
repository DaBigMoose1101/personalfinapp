VERDICT: CHANGES

`npm test`: type check clean, 94 files and 2034 tests passed. I read all 12 function bodies.

## Required changes

1. `packages/shared/src/cost-cuts.ts`, `unlabeledAverage` (last two lines): it can return `-0`, against the spec ("never `-0`") and its own doc comment ("Never -0"). `Math.round(sum / months.length)` is `-0` when the quotient is in [-0.5, 0), and `avg < 0 ? 0 : avg` lets it through because `-0 < 0` is false. Reproduced: one unlabeled +1 cent transaction on a `credit` account with three months gives `Object.is(result, -0) === true`. JSON and `formatCents` hide it today, so the fix is small: `return avg > 0 ? avg : 0;`. In `cost-cuts.test.ts` "is never negative, and 0 without months", add a refund of 1 cent over `MONTHS` checked with `Object.is(..., 0)`. The current 900 cent case gives -300 and never reaches this path.

## Suggestions

- `cost-cuts.ts`, `costCuts`: `categorySums` and `feeSums` hold the very same maps; one array passed to both `categoryCuts` and `feeCuts` is enough.
- `cost-cuts.ts`, `costCuts`: the `let filteredData: DataSet | undefined` / `filteredData ?? data` pair can be a single `const source = { ...data, transactions: data.transactions.filter(...) }`.
- `README.md`, "Ask an agent about your finances": the line ending in `get_cost_cuts` was not rewrapped and is much longer than its neighbours.

## Checked

AC2 to AC9 are met, and their tests would catch wrong results for cadences, the 499/500 limit, the tie, the exclusion of subscription ids, the `constructor` id and names kept inside `untrusted`. AC1 passes. Money stays in integer cents with deliberate rounding. I found no scope creep. `unlabeledCents` counting an unlabeled older subscription transaction follows spec step 6 as written.
