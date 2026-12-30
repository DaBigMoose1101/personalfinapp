VERDICT: PASS

## Required changes

None.

## Suggestions

All in `packages/shared/src/receipt-check.ts`, outside the rules in `rework.md`, and not blocking: approval, or a bank
transaction of that exact amount, is still needed.

1. `findNumbers`: grouped thousands without a marker in front still give their last part. `1 234.56 USD` is `ok` for
   $234.56. `rework.md` accepts this, because it has the same shape as `2 150.00 USD`. `$1'234.56` (apostrophe groups) is
   also `ok` for $234.56. Both could be listed under the README's limits.
2. `markerAfter`: rarer separators (U+2028, U+2029, vertical tab, form feed, U+0085) become a space in `cleanEmailText`, so
   `22.50 EUR<U+2028>1 item $22.50` is still `ok` for 2250. `rework.md` names only `\n` and `\r`. If wanted, the cleaner
   should turn these into `\n`; `markerAfter` can't see them.

## Rework follow-up (`rework.md`)

- **Rule 1, marker across a line break: done.** All three examples give `not-usd`, also with `\r\n` and with a space before
  the break. This closes my round 2 suggestion 1.
- **Rule 2, bare `.` or `,` before a number: done.** `.45 USD`, `$.45` and `,45 USD` give `missing` for 4500.
- **Rule 3, space-grouped thousands: done.** `$1 234.56` gives `missing` for 23456 and for 100, also with no-break and thin
  spaces and with `USD` in front. `$1 234 567.89` gives `missing` for 56789, and `2 150.00 USD` still gives `ok` for 15000.
- The new tests assert these results directly, so they would catch a wrong answer.
- The extra refusals build.md lists (`USD.45`, `$5 100 points`) fail safe.
- `findNumbers` always advances, so the endless loop of the first patch is gone. Eight repeated hostile inputs of 512 KiB, in
  subject and body at once, each took about 0.1 seconds or less.

## What was checked this round

- The rework commit (`9ed59f1`), line by line. It changes only `receipt-check.ts` and its test file.
- The rest of the diff again: `server/src/receipts.ts`, `applyReceiptChange`, `markSubmitted`, the schemas, the tool
  registration, the sync and import wiring, and the two web components. The earlier conclusions on authorization, injection,
  stored data, error text and file integrity still hold.
- No new third-party dependency, secret or real financial data.
- Ran `npx vitest run receipt restrictions email-http`: 9 files, 404 tests passed. The full suite was not rerun.
