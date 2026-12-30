VERDICT: PASS

The round 6 required change is fixed. `npm test` exits 0 here (type check clean, 135 files, 3506 tests).

- `markerAfter` again sees a foreign code or symbol on the line below the amount. All the rows from my round 6 table, and
  security's `Total\n22.50\nEUR\nSave $22.50`, give `not-usd`. `22.50\nUSD` is still not USD.
- The new tests cover those rows and `markerAfter` on the next-line cases, so they fail if the skip is narrowed again.
- 600,000 random short texts compared with `a32e74e` (before the round 5 rework): none is `ok` now that was not `ok` then.
- The last commit changes only `receipt-check.ts` and its test.

`$22.50\r\nEUR` is still `ok` when `checkReceiptAmount` is called directly. This is not reachable, because
`cleanEmailText` turns `\r\n` and `\r` into `\n` before the check.

## Required changes

None.

## Suggestions

Still open from round 6, all optional:
- `markerAfter`: the `$` branch returns `null` both ways and can be one line.
- `markerBefore` step 5: the look-back loop has no limit although the comment says at most 4 letters, and `[A-Za-z]`
  does not treat letters such as `é` as part of the word (it only refuses more).
