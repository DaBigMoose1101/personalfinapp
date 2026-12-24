VERDICT: PASS

**Required changes**

None.

**Suggestions** (non-blocking)

1. packages/web/src/CostCutsSection.tsx:49-51: the headers "Now", "After" and "Saves" don't say the amounts are monthly. Only the total line above says so. A short line or caption such as "Amounts are a month." would help someone reading the table on its own, including by screen reader. The spec fixes the column names, so this is optional.
2. packages/shared/src/cost-cuts.ts:560 (shown at CostCutsSection.tsx:101): older unlabeled charges of a listed subscription are counted in "spending has no label, so it isn't looked at", although the subscription's cut already covers them. The user may label them and see no change in the cuts. Leaving the ids in `subscriptionIds` out of the unlabeled average would make the sentence accurate. This needs a change to spec step 6, which the build follows as written.

Checked from the diff and surrounding code, not in a browser: the empty states (no cuts, fewer than two full months), the text for each kind of row, table labelling, row headers and keyboard scrolling (same pattern as the other sections), and bank names rendered as React text. The section changes no records, so no confirmation or undo is needed.
