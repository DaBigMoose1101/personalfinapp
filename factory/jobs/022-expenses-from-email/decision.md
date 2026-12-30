APPROVE

Every check passes and the currency gaps that caused the earlier escalations are closed. Nothing here needs a person:
no data migration, no authentication or encryption change, no money moved and no new recipient of data. The agent's only
new power is `submit_receipt`. An unmatched receipt counts only after the user approves it, and a wrong match only adds
details to a transaction and can be undone.

## Qwen (from `build.md`)
35 functions: 19 never patched, 16 patched, 0 fell back to Claude.

## Checks
1. **Reviews:** pass. All four files in `round-7/` start with `VERDICT: PASS`, with no required changes.
2. **Tests:** pass. `npm test` exits 0 (type check clean, 135 files, 3506 tests). The worktree is clean afterwards.
3. **Acceptance criteria:** met. I read the non-test code and the server, HTTP and MCP receipt tests. For the web and
   matching tests I read the code and the test names, and the tests pass. I also ran 33 amounts through
   `checkReceiptAmount`, including most examples in `rework.md`; all gave the required result. AC16's docs were
   checked by reading. `rework.md` overrides the spec's rule for unmarked amounts, and the code follows `rework.md`.
4. **Merge:** pass. `git merge-tree --write-tree main factory/022-expenses-from-email` exits 0.
5. **Scope:** pass. The diff holds what the spec and `rework.md` ask for, plus the confirmation before "Remove" that the
   round 1 UX review required. No new third-party dependency.

## Known limits, not blocking
- `$22.50 Mexican pesos` is accepted as USD, because only a listed word directly after the number counts. The README
  says currency words can be missed and to check the currency before approving. If exactly one bank transaction has that
  amount and a nearby date, the receipt is attached without that review.
- Real USD receipts that show only `Total 45.00`, or `USD` on another line, are refused. This was accepted in `rework.md`.
- "Reject" is permanent and has no confirmation; the README says so.
- Not tested: a real inbox. I did not look at the dashboard in a browser.
