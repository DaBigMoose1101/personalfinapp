APPROVE

Adds the "At a glance" section on Home and `week` in `get_spending_limit`, as specified. It is read-only,
calculated from existing data: no migration, no change to login or tokens, no money moved, no new third party,
no dependency. The assumptions (week follows the local date, rounding as in the existing limit) are shown or
documented, and easy to change later because nothing is stored.

**Qwen** (from `build.md`): 3 of 5 passed first try, 2 were patched once each, 0 fell back to Claude. The first
run for `weekly-budget.ts` also hit a server error after writing `week-dates`, so a second brief was used.

**Checks** (branch at 08389ba)

1. Reviews: pass. All four files in `round-2/` start with `VERDICT: PASS`. The one required change of round 1
   (gap above the table) is fixed.
2. Tests: pass. I ran `npm test`: exit 0, 143 files, 3640 tests. `git status --short` is clean.
3. Acceptance criteria: met.
   - AC1: the suite passes, including the bundle test; no dependency added; the existing tests of `spendingLimit`,
     `spendingLimitReport` and `SpendingLimitSection` are not in the diff.
   - AC2 to AC8: I read `weeklyBudget` against the spec's steps; the tests assert the spec's numbers.
   - AC9, AC10: both callers use data `withinBankDates`; tests cover the label change, the later email expense, the
     token and that nothing is written. The agent's `week` has no bank text.
   - AC11: first on Home; each row and sentence is tested.
   - AC12: I repeated it in headless Firefox with sample data and a 320px viewport: page scroll width 320, glance
     table 286 of 286, gap above the table 8px.
   - AC13: the README and `docs/architecture.md` contain what is listed.
4. Merge: clean. `merge-tree --write-tree main` exits 0.
5. Scope: nothing beyond the spec. The small additions (exported `weekDates`, a scoped spacing rule in
   `styles.css`) serve the feature.

**Optional follow-up**, not blocking: Home shows two weekly figures ("Budget this week" and the spending limit's
"a week") without saying why they differ.
