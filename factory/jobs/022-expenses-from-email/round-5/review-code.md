VERDICT: PASS

`npm test` passes here (type check clean, 135 files, 3396 tests).

The round-4 required change is fixed. `markerBefore` step 5 (`packages/shared/src/receipt-check.ts`) drops a `USD` or `$`
that trails a number on the line above, and foreign markers are kept. The three quoted emails and `1.00 $\n45.00` are
tested and would give `ok` without the fix. `Total USD\n45.00` and `Total $\n45.00` are still `ok`. Because the text is
cleaned first (`normalizeEmailSpace`: CRLF to `\n`, runs of spaces collapsed, line ends trimmed), CRLF, double-space and
trailing-space variants don't get round the check. The README wording matches the code.

## Required changes

None.

## Suggestions

- A marker alone on its line between two amounts (`1.00\nUSD\n45.00`) still counts for both. This is outside the fix
  asked for in round 4; note it if table-style emails turn out to be laid out that way.
- Still open and non-blocking: the redundant final `else { usd = false; }` in `findOccurrences`, the `$` branch of
  `markerAfter` that returns null either way, and the second read of the bank sources in `attachReceipt` and
  `unmatchReceipt`.
