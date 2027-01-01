APPROVE

Every check passes, and nothing here needs a person: no data migration, no authentication or encryption change, no money
moved and no new recipient of data. The sections move onto three addresses and the chat's scrolling follows the shown page.
The spec's assumptions (addresses, which section is where) are cheap to change later.

## Qwen (from `build.md`)
10 functions: 9 passed first try, 1 patched once (`chat-log`), 0 fell back to Claude.

## Checks
1. **Reviews:** pass. All four files in `round-1/` start with `VERDICT: PASS`, with no required changes.
2. **Tests:** pass. `npm test` exits 0 (type check clean, 140 files, 3600 tests). The worktree is clean afterwards.
3. **Acceptance criteria:** met. I read all the non-test code and docs changes, the changes to existing tests, and the new
   server, static, `main-pages` and `pages-app` tests. I did not read `page.test.tsx`, `PageNav.test.tsx` or
   `pages.test.ts`; they pass.
   - AC12, in headless Firefox with the built app and sample data at a 320px viewport: no page scrolls sideways, all three
     links are visible and 44px high, Tab and Enter change page with an outline, and back works.
   - AC8, in the same browser with a 40-message chat: returning keeps the log at its end, or at the place the user had
     scrolled up to. This answers the question the code and UX reviews left open, for Firefox only.
4. **Merge:** pass. `git merge-tree --write-tree main factory/023-three-pages` exits 0.
5. **Scope:** pass. Nothing beyond the spec, apart from a few lines of reformatting in `App`. No new dependency.

## Known limits, not blocking
- Chrome was not checked.
- The reviewers' suggestions are still open. The most useful: look up the current link inside the `<nav>` rather than the
  whole document, and drop the `try`/`catch` in `go`, which would hide a failed page change.
