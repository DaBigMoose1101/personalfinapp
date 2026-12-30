VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/shared/src/receipt-check.ts:161` (`markerAfter`): the check for a following digit crosses a line break. Run and
   confirmed: `Total 22.50 EUR\n1 item $22.50` gives `ok` for 2250, while `Total 22.50 EUR\nitem $22.50` gives `not-usd`.
   A foreign total can therefore pass if the same figure also stands in the email as USD. This follows the spec's wording and
   the effect is small: approval, or a bank transaction of that exact amount, is still needed. I agree with build.md that it
   suits a follow-up: when the character after the marker is a newline, keep the marker with the number before it.
2. Still open from round 1, outside the spec's rules and not blocking: `.45 USD` and `$1 234.56` give an amount from part of a
   number, and `($5.00)` and `$5.00-` are not seen as credits. They could be listed under the README's limits.

## Round 1 follow-up

- **Suggestion 1 (repeated refund phrases): fixed.** All four patterns have `g` and replace with a space. Real refund words
  beside an ignored phrase are still found (`Refund policy refund` and `Refund policy. You were refunded` are `true`). The new
  tests repeat each of the four phrases, so they would catch losing the flag. Four long repeated inputs, up to about 560 KB,
  each took 3 ms or less, so the flag adds no slow path.
- **Suggestions 2 and 3: declined** as outside the spec. Accepted; see above.

## What was checked this round

- The round 1 fix commit (`5e934d7`), line by line. The only server-side or shared code it changes is `mentionsRefund`.
- `ReceiptNote`: removal now needs a second click, does nothing while saving, and sends only the receipt's id. Merchant and
  subject are still React text and attribute strings. The state hooks run before the early return.
- The security-sensitive code of the whole diff again: the receipt checks, `server/src/receipts.ts`, `applyReceiptChange`,
  `markSubmitted`, the schemas, the tool registration and the sync and import wiring. The conclusions of round 1 on
  authorization, injection, stored data, error text and file integrity still hold.
- No new third-party dependency, secret or real financial data in the diff.
- Ran `npx vitest run receipt restrictions email-http`: 9 files, 366 tests passed. The full suite was not rerun.
