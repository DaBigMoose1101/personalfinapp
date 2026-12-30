VERDICT: PASS

`npm test` passes here (type check clean, 135 files, 3373 tests).

Round 2 had no required changes. The rework (`5e934d7..9ed59f1`, only `receipt-check.ts` and its test) meets all three
rules in `rework.md`, and the doc comments match:

1. A digit takes the marker only on the same line. This also closes my round-2 `markerAfter` suggestion.
2. A run directly after `.` or `,` is skipped.
3. Space-grouped thousands after a marked 1 to 3 digit run are skipped, longer groups included; `2 150.00 USD` still
   gives 15000.

The new cases in `receipt-check.test.ts` cover each rule at both the helper and `checkReceiptAmount` level, so they would
fail if a rule were dropped. I also probed the grouping walk with about 512 KiB of hostile input (two shapes, 59 ms
together).

## Required changes

None.

## Suggestions

- `packages/shared/src/receipt-check.ts`, `findNumbers`: space grouping is only detected with a marker before the number,
  as `rework.md` asks. `1 234.56 USD` still gives `ok` for 23456. The amount is still in dollars and needs a wrong
  submission, and the user can undo it.
- Still open from round 2, none blocking: `settle` reads `rules.json` after the sync has written its files;
  `ReceiptNote` never resets `cancelled`; `dateInputRef` is declared below its handler in `ReceiptSuggestionItem`;
  `markerAfter`'s `$` branch returns null either way; `attachReceipt` and `unmatchReceipt` read the bank sources twice.
