VERDICT: CHANGES

`npm test` passes here (type check clean, 135 files, 3386 tests). The round-3 rework (`9ed59f1..5ecefcb`) does what it
says for an amount with no marker anywhere near it: all five examples in `rework.md` give `not-usd`, the dead
`unmarkedIsUsd` code is gone, the new tests would fail if the old rule came back, and the README limits match what the code
returns. Round 3 (my last review) had no required changes. One hole in the new rule remains.

## Required changes

1. `packages/shared/src/receipt-check.ts`, `markerBefore` step 2 (`/\s/` also matches `\n`), used by `findOccurrences`: an
   amount with no marker of its own takes the trailing `USD` of the number on the line above, and is recorded as USD.
   Confirmed with `checkReceiptAmount("Receipt", body, cents)`:

   - `"Tax 1.00 USD\n22.50 euros"`, 2250: `ok`
   - `"Save 1.00 USD\n500.00 kr"`, 50000: `ok`
   - `"Fee 0.00 USD\n45.00"`, 4500: `ok`

   This breaks rule 1 of the round-3 rework ("no currency marker of its own never counts as USD"). It also contradicts
   rule 1 of the round-2 rework ("a marker after a number stays with it across a line break"): `markerAfter` gives that
   `USD` to the first number and `markerBefore` gives it to the second one too.

   Fix: do not take a `before` marker as USD (or as a bare `$`) when a line break separates it from the amount and the
   marker itself trails a number on its own line (digit, at most one same-line whitespace, marker). A marker on a line
   with no number before it (`"Total USD\n45.00"`) can keep working, and foreign markers can stay as they are, since
   they only refuse. Add the three cases above as tests that fail first, plus `1.00 $\n45.00`.

## Suggestions

- `findOccurrences`: the final `else { usd = false; }` repeats the initial value and can be removed.
- The earlier non-blocking points (`markerAfter`'s `$` branch returns null either way, the double read of the bank
  sources in `attachReceipt` and `unmatchReceipt`) are still open.
