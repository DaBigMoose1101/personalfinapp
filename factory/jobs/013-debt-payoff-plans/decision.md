APPROVE

The dashboard compares paying off debts highest rate first and smallest balance first, and saves the extra payment and missing
terms the user types. All checks pass and nothing here needs a person: it only calculates and displays, its one new data file
holds only what the user typed, and there is no migration, new dependency, new third party or money movement. The new routes use the
existing token checks unchanged.

## Qwen counts (from build.md)
21 functions: 16 passed first try, 5 were patched, 0 fell back to Claude. In review round 1, `terms-form` and `extra-form` were
patched once more.

## Checks
1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. The round 1 data-loss bug (saving a form erased saved
   values the user hadn't touched) is fixed in the code, with tests for untouched, partly edited and cleared fields.
2. **Tests: pass.** I ran `npm test`: exit 0 (type check; 88 files, 1993 tests). The worktree is clean before and after.
3. **Acceptance criteria: met**, by reading the code and tests.
   - AC1: existing tests changed only for the overview field, section heading, tool count and data file.
   - AC2 to AC4: the simulation follows the spec's steps, and the tests assert its table, tie-breaks, lender 0, missing terms, no
     transactions and null plans.
   - AC5, AC6: the parser examples and both sample data cases are tested.
   - AC7, AC10: tests over HTTP cover tokens, 400 without echo, 404 writing nothing, removal, bank sync and damaged files.
   - AC8: the report has the exact keys, names appear only in `untrusted`, and sixteen tools are listed.
   - AC9: tests cover the section's texts, both forms and a hostile name shown as text.
   - AC11: README.md and `docs/architecture.md` are updated.
4. **Merge: clean.** `git merge-tree` against `main` exits 0.
5. **Scope: pass.** 42 files. The only additions beyond the spec's wording are small CSS rules, which the UI review required.

## Notes (not blocking)
- Not viewed in a browser. The `.plan-form` CSS rules also apply to the budget and goal suggestion forms.
- Left over from the reviews: redundant guards in `debtPayoff`, import order in `overview.ts`, and small spacing points.
