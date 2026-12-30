VERDICT: PASS

## Required changes

None.

## Suggestions

All in `packages/shared/src/receipt-check.ts`, outside the rules in `rework.md`, and not blocking: approval, or a bank
transaction of that exact amount, is still needed. Each was confirmed by running it.

1. `markerBefore` (step 2): the one whitespace character before a number may be a line break, so a marker ending the line above
   counts as the number's own. `USD\n22.50 kr` and `$\n22.50 kr` give `ok` for 2250. This is the mirror of what `markerAfter`
   now refuses. Accepting only a same-line space would close it, but would refuse layouts with `$` and the amount on
   separate lines.
2. `findOccurrences`: a `$` amount followed by an unlisted currency word is still USD: `$45.00 pesos` and `$45.00 cad` give
   `ok`. The amount has its own `$`, so this follows the rule. It could be listed in the README's limits.
3. Still open from round 3: `22.50 EUR<U+2028>1 item $22.50` gives `ok` for 2250, because `markerAfter` ends a line only at
   `\n` and `\r`. `1 234.56 USD` read as 234.56 is accepted by `rework.md` and is now in the README.

## Rework follow-up (`rework.md`, "Rework after round 3")

- **Rule 1, unmarked amounts are never USD: done.** `findOccurrences` sets `usd` only from the number's own marker. The new
  tests assert `not-usd` for all five quoted emails, and `ok` for `Total $45.00`, `Total 45.00 USD` and an unmarked amount that
  also appears with its own marker. They would catch the old rule coming back. I also ran most of these separately.
- A marker belonging to the next number doesn't leak back: `Total 45.00\nUSD 5.00` and `Total 45.00 $ 5.00` give `not-usd`.
- **Rule 2, old code removed: done.** `unmarkedIsUsd` is gone from the code and tests. What was removed could only allow an
  amount; the foreign-marker, refund and credit checks are unchanged.
- **Rule 3, README: done.** It says `$1'234.56` is read as 1, not 234.56 as `rework.md` says. That matches the code and
  tests, and build.md explains it.
- The extra refusals build.md lists (`45.00 $`, `USD: 45.00`, `45.00 USD 2 items`) fail safe.

## What was checked this round

- The rework commit (`5ecefcb`), line by line. It changes only `receipt-check.ts`, its tests and the README.
- The non-test code again: `receipt-check.ts`, `receipts.ts` (shared and server), `applyReceiptChange`, `markSubmitted`, the
  schemas, the tool registration, the sync, import and overview wiring, and the two web components. The earlier conclusions on
  authorization, injection, stored data, error text and file integrity still hold.
- Six repeated hostile inputs of 512 KiB, in subject and body at once, each took under 0.1 seconds.
- No new third-party dependency, no secret, and no logging of receipt data.
- Ran `npx vitest run receipt restrictions email-http`: 9 files, 417 tests passed. The full suite was not rerun.
