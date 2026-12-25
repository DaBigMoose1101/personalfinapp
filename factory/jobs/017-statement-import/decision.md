APPROVE

The code does what the spec asks, every check passed, and I found no blocking defect. Nothing here needs a person's
decision: no existing data is migrated, how tokens are checked is unchanged, no money moves, and there is no new third party.

One thing to know: this is the first feature meant for real bank data. Claude can read imported transactions, and what it
looks up goes to Anthropic. I didn't escalate because the backlog asked for the import, the user accepted that data flow in
job 007, and the README says so. Imports are stored in the sample or sandbox set, and `npm run sample-data` deletes those in
the sample set. The dashboard and README warn about that.

## Qwen counts (from build.md)
48 functions, all by Qwen, none fell back to Claude. Before review, 23 needed no patch and 25 were patched (30 patches).
Round 1 added 11 patches and round 2 added 3. That makes 44 in total, with 18 functions never patched. `functions.json` agrees.

## Checks
1. **Reviews: pass.** All four files in `round-3/` start with `VERDICT: PASS`. The three items in `rework.md` are done in the code.
2. **Tests: pass.** I ran `npm test` at 7aaca19: type check clean, 113 files and 2480 tests passed, exit 0. `git status --short` is empty.
3. **Acceptance criteria: met**, from reading the code, tests and docs.
   - AC1: existing tests changed only for the notice and the new section's heading.
   - AC2 to AC5: the readers follow the spec. I also ran my own amounts, dates, a split CSV with a preamble, a card CSV and a
     December to January statement, and all came out as the spec says.
   - AC6, AC7: the PDF tests use the real worker and cover each error. The HTTP tests cover tokens, Host, Origin, method, size limits and no echo.
   - AC8, AC9: saving again replaces the rows, other accounts are refused, a damaged file changes nothing, and removal touches only that import.
   - AC10: the dashboard tests cover the listed cases.
   - AC11: I built the web bundle and found no PDF library in it; `bundle.test.ts` checks for zod. `unpdf` 3.1.0 is the only new dependency.
   - AC12: README.md and `docs/architecture.md` are updated.
4. **Merge: clean.** `merge-tree` exits 0, and `main` has not moved since the branch point.
5. **Scope: pass.** The additions beyond the spec's text are small and support it: the "Amounts are in" select, a confirm step before
   removal, a browser check of PDF size, and a memory watch on the PDF worker. The last three came from reviews.

## Not blocking
- No real bank statement was tried, and nothing was viewed in a browser. PDF layouts vary, so check the first real import row by row.
- A CSV row dated before 1990 shows in the preview, then makes the whole save fail with "Invalid input". Unticking it avoids that.
- After a failed PDF read, choosing the same file again may do nothing in a browser. Choosing another file or reloading helps.
- A typed balance stays when the account is changed, so check it before importing.
- The PDF memory limit is checked every 50 ms, so a hostile file can briefly exceed it. The security review measured a peak of about 2.2 GB.
