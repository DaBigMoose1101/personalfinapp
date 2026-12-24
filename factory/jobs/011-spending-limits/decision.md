APPROVE

The change is a read-only calculation, one dashboard section and one read-only agent tool. The code
follows the spec, the tests pass, and nothing in it needs a person to decide.

**Qwen:** 11 functions: 10 passed first try, 1 patched once (`limit-summary`), 0 fell back to Claude.

## Checks

1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`.
2. **Tests:** pass. I ran `npm test` in the worktree: type check clean, 81 files and 1864 tests
   passed, exit 0. `git status --short` is empty afterwards.
3. **Acceptance criteria:** met. I read the new code, the forecast functions it reuses, the new tests
   and the changes to existing tests.
   - AC1: existing tests changed only for the tool count, the new overview field and the new heading.
   - AC2 to AC6: the formula, period bounds, main income tie rules, savings detection and conditional
     assumptions match the spec, and the tests cover the listed cases, including the sample data.
   - AC7, AC8: the route uses the existing token, method and header rules with a strict empty input.
     The tool is read-only, and bank names appear only inside `untrusted`.
   - AC9: the section's texts match the spec. Bank names are only React text.
   - AC10: the calculation writes nothing, and a test compares the files before and after.
   - AC11: `README.md` and `docs/architecture.md` are updated as asked (checked by reading).
4. **Merge:** clean. `git merge-tree --write-tree main factory/011-spending-limits` exits 0.
5. **Scope:** nothing beyond the spec, apart from a small CSS spacing rule that the round 1 UI review
   required.

**Escalation triggers:** none. No migration, stored data, authentication or encryption change, money
movement, new dependency or new third party. The agent can read one more report, built from data it
could already read. The spec's assumptions (largest income sets the period, irregular income left
out) are documented and easy to change later, since nothing is stored.

## Optional follow-ups

- A late paycheck shows as due tomorrow, with no note that it is overdue (UX review).
- "Expected income" also includes pay already received (UX review).
- `limitItems` scans each item's ids for every transaction; a `Set` would be faster (code and security reviews).
