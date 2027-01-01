VERDICT: PASS

**Required changes**

None.

Checked: `npm test` in the worktree exits 0 (type check, 140 files, 3600 tests). I read the diff's function bodies and the
new and changed tests against AC1-AC11 and AC13 and found no correctness bug. No money or date handling changes, and no new
dependency. AC12 (320px, keyboard, in a browser) rests on the builder's report; I did not repeat it.

**Suggestions** (non-blocking)

1. `packages/web/src/PageNav.tsx:64`: `document.querySelector('[aria-current="page"]')` searches the whole document. It
   works because the nav comes first, but a later `aria-current="page"` elsewhere could take the focus. A ref on the
   `<nav>`, queried from there, removes that dependency.
2. `packages/web/src/page.ts:40-53`: the `try`/`catch` in `go` swallows every error and isn't needed. If `pushState` threw,
   the click (already `preventDefault`ed) would silently do nothing. Delete it.
3. `packages/web/src/ChatSection.tsx:62-72`: jsdom can't show whether a real browser keeps the log's `scrollTop` across
   `hidden`. If one resets it, a user who had scrolled up would return to the top of the conversation. Worth one manual
   check in Firefox and Chrome with a long conversation.
