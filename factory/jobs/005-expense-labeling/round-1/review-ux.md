VERDICT: CHANGES

**Required changes**

1. `packages/web/src/SaveStatus.tsx:22` (message set at `packages/web/src/changes.ts:45-46`): a failed save shows only the server's bare text, with no next step, and the page is not refreshed.
   - When the agent replaces a suggestion while the page is open, Approve or Reject answers "That suggestion is no longer waiting." The old suggestion stays on screen looking as if it is waiting, its replacement is invisible, and every retry gives the same error. Nothing says to reload. "That rule no longer exists." and "That transaction no longer exists." behave the same way.
   - A disk failure shows only "Internal error", which does not say that a change was involved or whether it was saved.
   - Fix (client only, server messages unchanged): in the save line, say that the change could not be saved or confirmed and what to do, for example "Couldn't save: That suggestion is no longer waiting. Reload the page to see the latest." Leave the "app isn't running" message with its own instruction. Refetching the overview after a failed change would also solve the stale list, but the reload wording is enough and stays within the spec.

**Suggestions**

- `packages/web/src/RulesSection.tsx:57,63,86`: after Approve, Reject or Remove succeeds, the focused button disappears and focus falls to the page body. Moving focus to the section heading, or to the next item's button, would keep a keyboard or screen reader user in place.
- `packages/web/src/RulesSection.tsx:86`: Remove acts on one click. Stored labels are untouched, but the dashboard cannot recreate the rule (the agent has to suggest it again). A confirm step, or a line saying what removal does ("Matching transactions go back to their earlier category"), would help.
- `packages/web/src/TransactionsSection.tsx:37-40`: on Windows and Linux, arrow keys on a closed select fire `change`, so a keyboard user saves each category passed through as their own label. That label then overrides rules and cannot be cleared back to Unlabeled. The spec asks for save on change, so this does not block; consider it in a follow-up (for example, commit keyboard changes on Enter or blur).
- `packages/web/src/styles.css` (`.save-line`): after the first save, the sticky line stays at the bottom and can cover a focused row while tabbing. `html { scroll-padding-bottom: 3rem; }` would prevent that.
- `packages/web/src/RulesSection.tsx:45-95`: the two sections pushed into `elements` have no `key`, so React warns in the console. Returning them in a fragment as `{a && ...}{b && ...}` avoids it.
- The app has not been run in a real browser (see build.md). Check the rules list and the save line by eye before merging.
