VERDICT: PASS

`npm test` passes here (type check clean, 135 files, 3335 tests).

Round-1 required change 1 (ignored refund phrases blanked only once) is fixed: all four patterns in `mentionsRefund`
now have the `g` flag and replace with a space, and the new cases in `receipt-check.test.ts` use each phrase twice,
including the two `checkReceiptAmount` cases, so they would fail if the flag were dropped.

## Required changes

None.

## Suggestions

- `packages/shared/src/receipt-check.ts`, `markerAfter` (still open from round 1, deferred by the builder): `\s` includes a
  newline, so in `"22.50 EUR\n1 item\n$22.50"` the `EUR` goes to the "1" and the result is `ok`. It needs a second,
  USD-marked copy of the same amount, and the spec wording allows it. A same-line rule for "a digit follows" would close it.
- `packages/server/src/receipts.ts`, `settle` (called from `applyBankUpdate`): it reads `rules.json` through
  `readBankSources`, which happens after the sync has written its files. A damaged rules file would then fail the sync just
  before the sync state. Repeating the sync repairs it, so this is minor.
- `packages/web/src/TransactionsSection.tsx`, `ReceiptNote`: `cancelled` is never reset, and focus is only handled for
  Cancel, not for the confirming "Remove".
- `packages/web/src/ReceiptsSection.tsx`, `ReceiptSuggestionItem`: `dateInputRef` is declared below the handler that reads
  it; move it up with the other refs.
- The other round-1 tidying suggestions (`markerAfter`'s `$` branch and repeated "digit follows" code, `attachReceipt` and
  `unmatchReceipt` reading the bank sources twice) still apply and change no behaviour.
