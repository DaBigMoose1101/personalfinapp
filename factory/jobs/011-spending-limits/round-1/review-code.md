VERDICT: PASS

`npm test` in the worktree: type check clean, 81 files and 1862 tests passed. I read every Qwen body
in `spending-limit.ts`, `reports.ts` and `SpendingLimitSection.tsx` against the spec and found no
correctness bug. Money stays integer cents, the floor in step 7 is deliberate, no -0 gets through,
label lookups use `Object.hasOwn`, and bank names reach the agent only inside `untrusted` and the
page only as React text. The `forecast.ts` change is only the two exports.

**Required changes**

None.

**Suggestions**

1. `packages/shared/src/spending-limit.test.ts` (`describe("savings")`): no case has a recurring
   deposit into a savings account that is not labeled `transfer`, such as monthly interest. Every
   recurring deposit into savings there is a transfer, so these tests would not notice if
   `savingsData` lost its label filter. Add monthly unlabeled interest on `sav` and expect it under
   `income` with `savingsCents` 0.
2. `packages/shared/src/spending-limit.ts`, `limitItems`: `item.ids.includes(tx.id)` runs for every
   item and every transaction before the date test. Test the date range first, or build a `Set` of
   each item's ids, so a long history doesn't slow the overview.
