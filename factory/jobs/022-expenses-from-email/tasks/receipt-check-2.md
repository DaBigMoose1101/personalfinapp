target: packages/shared/src/receipt-check.ts
markers: text-currencies, find-occurrences, mentions-refund, refund-mask, check-receipt-amount

## Functions
```ts
/**
 * Whether a "$" without a prefix means US dollars in this text. "Whole word" means no letter
 * (\p{L}) touches it ("USD25" still holds the word USD; "XUSD" does not). Codes are matched in
 * uppercase only.
 * bareDollarIsUsd is true unless some "$" has, touching it on the left, a run of letters that is
 * exactly one of FOREIGN_DOLLAR_PREFIXES, or one of DOLLAR_CODES is a whole word in the text.
 * Returns { bareDollarIsUsd } and nothing else.
 * Linear time: patterns such as /(?<![A-Za-z])(?:C|CA|...)\$/ with a fixed list are fine.
 */
export function textCurrencies(text: string): TextCurrencies {
  throw new Error("not implemented");
}

/**
 * The places in `text` where the amount `cents` stands, in order. For each findNumbers(text) entry
 * with that cents value, take before = markerBefore(text, start) and after = markerAfter(text,
 * end). Then:
 * - foreign: before.currency or after is "foreign" (foreign beats USD);
 * - usd (only when not foreign): true if before.currency or after is "usd"; else if
 *   before.currency is "dollar", currencies.bareDollarIsUsd; else false. An amount with no marker
 *   of its own is never USD, whatever else the text says;
 * - credit: before.credit.
 * A number with no marker at all AND no two decimals is not an occurrence (leave it out). Every
 * other match is one, even if it is neither usd nor foreign.
 */
export function findOccurrences(text: string, cents: number, currencies: TextCurrencies): Occurrence[] {
  throw new Error("not implemented");
}

/**
 * True if `text` has a refund word, in any letter case, as a whole word (no letter or digit
 * touching it): "refund", "refunds", "refunded", "refunding", "reversal", "chargeback",
 * "money back" or "credited". First blank out these phrases, which don't count: "refund policy",
 * "refund policies", "returns and refunds", "returns & refunds" (words may be separated by any
 * whitespace, also in "money back"). "refundable" and "non-refundable" are not refund words.
 * Linear time.
 */
export function mentionsRefund(text: string): boolean {
  throw new Error("not implemented");
}

/**
 * A Uint8Array of body.length: 1 at every index of a line that has a refund word
 * (mentionsRefund(line)), or whose nearest non-blank line above has one; else 0. Lines are split at
 * "\n"; a blank line is empty after trim(). Call mentionsRefund once per line, never once per
 * position, so it is linear time.
 */
export function refundMask(body: string): Uint8Array {
  throw new Error("not implemented");
}

/**
 * Whether an email, as cleaned text, supports a charge of `cents` US dollars.
 * currencies = textCurrencies(subject + "\n" + body). The occurrences are findOccurrences of the
 * subject and of the body, each searched separately with those currencies. The first that applies:
 * 1. no occurrence: "missing";
 * 2. any occurrence is foreign, or none is usd: "not-usd";
 * 3. mentionsRefund(subject), or every occurrence is a credit, or any occurrence IN THE BODY
 *    starts where refundMask(body) is 1: "refund";
 * 4. else "ok".
 * Never throws; linear time.
 */
export function checkReceiptAmount(subject: string, body: string, cents: number): AmountCheck {
  throw new Error("not implemented");
}

```
## Context
Constants and types are at the top of packages/shared/src/receipt-check.ts. findNumbers, markerBefore and markerAfter are implemented in the same file.

## Tests
packages/shared/src/receipt-check.test.ts: the describe block named after each function.

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess. Linear time: the input may be 512 KiB of hostile text, so no regex that backtracks quadratically (avoid patterns like /x\s*$/ run over the whole text, and never rescan from the start per match).
