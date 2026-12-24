APPROVE

The job adds a read-only calculation, a dashboard section and a read-only agent tool, as the spec asks. It stores
nothing, adds no dependency or third party, and touches no authentication, migration or money movement.

## Qwen counts (from build.md)
12 functions: 8 passed first try, 4 were patched (one of them again in review round 1), 0 fell back to Claude.

## Checks
1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. No `rework.md`.
2. **Tests: pass.** I ran `npm test` in the worktree: type check clean, 94 files and 2034 tests passed, exit 0.
   `git status --short` is empty afterwards.
3. **Acceptance criteria: met.** I read the code and tests.
   - AC1: existing tests change only for the overview field, the section heading and the tool count.
   - AC2 to AC5: `cost-cuts.ts` follows spec steps 1 to 7; the example, edge cases and sample data are tested.
   - AC6, AC7: exact report keys, names only in `untrusted`, route refusals, relabeling, seventeen tools, read-only.
   - AC8: every text, row kind and empty state, and a hostile name shown as text.
   - AC9: README.md and `docs/architecture.md` are updated; no "sixteen" is left.
4. **Merge: clean.** `git merge-tree --write-tree main factory/014-cost-cutting` exits 0.
5. **Scope: pass.** Nothing in the diff goes beyond the spec, apart from the expected FACTORY markers.

## Known and not blocking
- `unlabeledCents` also counts older unlabeled charges of a listed subscription, so labeling those may not change the
  list. This follows spec step 6 as written and never affects `totalCents`.
- The page was not viewed in a real browser. On a phone the table probably scrolls sideways, like the other wide tables.
