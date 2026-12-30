VERDICT: CHANGES

`npm test` passes here (type check clean, 135 files, 3496 tests). The five points of the round-5 rework are met for their
listed examples, but the `markerAfter` patch also dropped an existing refusal, and no test covers it.

## Required changes

1. `packages/shared/src/receipt-check.ts`, `markerAfter` (the whitespace skip before the `FOREIGN_WORD` test): a foreign
   code or symbol on the line after the amount is no longer seen. `j` now skips only same-line whitespace, so for
   `$22.50\nEUR` the character looked at is `\n` and the result is `null`. I ran `checkReceiptAmount` for 2250 against
   this commit and its parent:

   | Body | Before | Now |
   |---|---|---|
   | `$22.50\nEUR` | `not-usd` | `ok` |
   | `Total $22.50\nEUR` | `not-usd` | `ok` |
   | `$22.50\n€` | `not-usd` | `ok` |
   | `$22.50\nGBP` | `not-usd` | `ok` |
   | `USD 22.50\n€` | `not-usd` | `ok` |

   HTML mail turned into text often puts the currency in its own cell or line, so a foreign total would be recorded as US
   dollars. Rework point 4 only removes the USD marker on another line and says a foreign one "may keep refusing". Nothing
   asked for this, and the function's own doc comment still says `"22.50\nEUR" stays "foreign"`. The line-break check in
   the `USD` branch is now unreachable for the same reason.

   Fix: keep the same-line limit for the `FOREIGN_WORD` / `FOREIGN_LOWER_CODE` test only, and for the symbol and code
   checks skip one whitespace character of any kind (`/\s/`), as before. The existing `USD` line-break check then does its
   job. Add failing tests first: `markerAfter` gives `"foreign"` for `22.50\nEUR` and `22.50\n€`, `null` for `22.50\nUSD`,
   and `checkReceiptAmount` gives `not-usd` for `$22.50\nEUR`.

## Suggestions

- `markerBefore` step 5 collects the word before the space with `[A-Za-z]` only, so `\p{L}` letters such as `é` do not end
  the "whole word" test as the doc comment says. It only errs towards refusing.
- `markerAfter`: the `$` branch returns `null` both ways and can be one line.
