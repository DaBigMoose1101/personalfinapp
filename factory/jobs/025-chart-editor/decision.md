APPROVE

The code does what the spec asks and nothing beyond it. It adds one dashboard-only write route on top of the existing, unchanged `saveChart` checks. There is no data migration, no change to authentication or encryption, no money movement and no new third party. The spec's assumptions (section order, choices not saved, bars only) are cheap to undo.

## Qwen
19 functions: 12 passed first try, 7 passed after one patch, 0 fell back to Claude (from `build.md`).

## Checks
1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. There is no `rework.md`.
2. **Tests: pass.** I ran `npm test` in the worktree: type check clean, 149 files and 3738 tests passed, exit 0. `git status --short` was empty before and after.
3. **Acceptance criteria: met.** I read all the non-test code in the diff against AC1 to AC14, and the save-route tests in full; for the other new test files I read the test names and relied on the passing run.
   - AC9 (after changing page) has no automated test, and AC13's width rule needs a browser. I checked both in headless Firefox with the real server, a fresh build and throwaway sample data, in a 320px frame.
   - With a 120-character merchant, the page stayed 320px wide with the add form open, grouped by month and by merchant, after adding, while editing and in the remove confirmation.
   - The typed title survived going to Home and back. An HTML-like title showed as text.
   - Add, edit and remove worked end to end, and focus moved as AC11 describes in those flows. "Money in and out" was the first `h2`.
4. **Merge: clean.** `git merge-tree --write-tree main factory/025-chart-editor` exits 0.
5. **Scope: pass.** No dependency or agent tool change. Existing tests changed only for the section order, new props, empty text and the added removal step. The three round 1 spacing rules answer a UI review.

## Known, not blocking
- The `useMemo` in `ChartPreview` recomputes on every render, because `spec` is a new object each time. The output is correct.
- A refused save writes nothing but still raises the in-memory revision, as the existing queue does for every failed change.
- AC9's page change and the cash flow choices surviving one have no automated test. Pages are only hidden, so the state stays; I checked only the form in the browser.
