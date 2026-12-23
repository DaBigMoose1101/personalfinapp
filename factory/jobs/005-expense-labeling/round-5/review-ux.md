VERDICT: CHANGES

**Required changes**

1. `packages/server/src/labeling.ts`, `addCategory` (`readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[])`): if `categories.json` is damaged, the read error is swallowed, the list is treated as empty, and the file is overwritten with only the new name. The user sees "Saved" and every other category of theirs is gone, with no warning or undo. A missing file already reads as `[]` (`storage.ts`, `readDataFile`), so the catch only hides damage. This can happen when the file is edited by hand while the page is open, which a user may try because categories can't be renamed. Fix: remove the `.catch` so the `categories.json is damaged` error reaches the user and nothing is written, with a test. Remove the same catch in `labelTransactions`, `proposeRule` and `setUserLabel`, where it turns a damaged file into "No category has that name".

**Earlier rounds**

Round 4 had no required changes. The lookup it reviewed has been removed. I read the diff and surrounding code only; I did not run the tests, the app or a real agent. Item 1 comes from reading the code.

**Suggestions** (non-blocking)

- `packages/web/src/SaveStatus.tsx`: a refused category name ends with "Reload the page to see the latest.", which is the wrong next step and would drop the typed name. Show that sentence only for stale-data (404) errors, or leave it off for `/api/categories/add`.
- An answer given in chat is saved as the agent's label, so the agent asks again next time unless the rule is approved. The user asked that earlier categorizing be reused, so tell them this plainly at hand-off (`build.md` already records it).
- `packages/mcp/src/server.ts`, `INSTRUCTIONS`: `get_categories` lists at most 200 merchants. Tell the agent that when `totalMerchants` is larger than the list, it should ask by `merchant` before concluding there is no earlier choice.
- Categories can't be renamed or removed, so a typo stays in every category list. Worth a follow-up.
- Carried over: focus is lost after Approve, Reject or Remove; Remove has no confirm step; arrow keys on a closed category select save each value passed.
