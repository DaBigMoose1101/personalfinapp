APPROVE

The spending limit now covers the calendar month, so monthly bills such as rent are taken off once, and what is left is
broken down to a weekly and a daily limit, as the user asked. All checks pass, and nothing here needs a person: the feature only
calculates and displays, stores nothing, and is easy to undo.

## Qwen counts (from build.md)
8 functions: 6 passed first time, 2 were patched once before review, none fell back to Claude. `limit-summary` was patched once
more for review round 1.

## Checks
1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. The one required change from round 1 (React `key`
   warning) is fixed in the code and has a test.
2. **Tests: pass.** `npm test` exits 0 (type check; 81 files, 1864 tests). The worktree is clean before and after.
3. **Acceptance criteria: met.** Checked by reading the code and tests.
   - AC1: no use of `payer` or `nextPayday` for the spending limit remains under `packages/`. The removed tests covered choosing
     the main income, which no longer exists.
   - AC2 to AC6: the tests assert the spec's figures, month boundaries, leap year, December, two incomes, zero and shortfall, and
     both forms of the conditional assumptions. The formula in the code matches the spec.
   - AC7: the sample data tests assert the spec's figures for both dates.
   - AC8: the report has exactly the new keys, bank names appear only in each item's `untrusted`, and fifteen tools are listed.
   - AC9: the dashboard tests cover 1, 3, 7 and 10 days, the shortfall, and a hostile name shown as text.
   - AC10: README.md and `docs/architecture.md` describe the calendar month and no longer mention payday.
4. **Merge: clean.** `git merge-tree` against `main` (6892890) exits 0.
5. **Scope: pass.** 13 files, all called for by the spec. No change to `forecast.ts`, routes, authentication or dependencies, and no
   migration, money movement or new third party.

## Notes (not blocking)
- Not checked in a browser; the reviews and tests cover the markup and text only.
- Early in a month the limit counts pay that hasn't arrived, so it can exceed the cash in the account. The spec chose this, and the
  dashboard and README say so.
- Style leftovers from the code review: a repeated loop in `limitItems` and an unneeded `noNegZero`.
