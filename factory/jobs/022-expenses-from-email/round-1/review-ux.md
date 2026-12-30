VERDICT: CHANGES

## Required changes

1. `packages/web/src/TransactionsSection.tsx:91-99` (`ReceiptNote`, email expense branch): one click on "Remove" permanently destroys an approved expense. `rejectReceipt` is "for good", the same email is refused forever, there is no undo and no manual entry, so a mis-click loses the record and its place in every report. Nothing in the UI says it is permanent. The button sits inline in the transaction table. Fix: ask first, inline, as `PastImports` does in `ImportSection.tsx` (no `window.confirm`). Say what happens, for example "Remove this expense? That email can't be submitted again.", with "Remove" and "Cancel", focus on Cancel, and focus back on the first button after cancelling. Update the test in `web/src/receipts.test.tsx` to match.

2. `packages/web/src/ReceiptsSection.tsx:202-232` with `packages/web/src/styles.css:214-231`: the candidate `<ul>` is a plain flex child of a `.rules li` (flex-wrap, `align-items: center`), and only `p` gets `flex-basis: 100%`. When there is room, "None of these" and "Reject" therefore sit beside the candidate list, vertically centred between its rows, where they look like they belong to one candidate. The list also keeps the browser's default margin and left padding. (Read from the CSS; I could not take a screenshot.) Fix: give the nested list its own full-width row and reset its spacing, for example `.rules li > ul { flex-basis: 100%; margin: 0; padding: 0; list-style: none; }`, so the two whole-receipt buttons come below it.

## Suggestions

- `ReceiptsSection.tsx:147-151`, `:228-232`: "Reject" is also permanent for that email, and it sits next to "Approve" or "None of these". A short note ("Rejecting is permanent.") or the same inline confirmation would help.
- `TransactionsSection.tsx:91-99`: "Not this receipt" can't be undone, because the transaction goes into `declinedIds`. The receipt then moves to "Receipts to review", far above the table, and only "Saved" shows. If the click was a mistake and the user approves that suggestion, the purchase counts twice. Consider a confirmation, or a line saying where the receipt went.
- `server/src/receipts.ts` (`FUTURE_DATE`): the dashboard shows this to a user editing a date, but "Submit it once it has been paid." is worded for the agent, and the user has no submit action. A neutral ending such as "Use the day it was paid." would suit both. The spec fixes the current wording.
- `styles.css`: add `overflow-wrap: anywhere` for the receipt lines (`.receipt-note p` and the receipt items), so a long unbroken subject can't widen the page or table.
- README "Receipts": say that "Reject" and "Remove" are permanent.
