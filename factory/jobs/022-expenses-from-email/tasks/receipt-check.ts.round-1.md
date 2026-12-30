target: packages/shared/src/receipt-check.ts
markers: mentions-refund

## Functions (current code)
```ts
/**
 * True if `text` has a refund word, in any letter case, as a whole word (no letter or digit
 * touching it): "refund", "refunds", "refunded", "refunding", "reversal", "chargeback",
 * "money back" or "credited". First blank out these phrases, which don't count: "refund policy",
 * "refund policies", "returns and refunds", "returns & refunds" (words may be separated by any
 * whitespace, also in "money back"). "refundable" and "non-refundable" are not refund words.
 * Linear time.
 */
export function mentionsRefund(text: string): boolean {
  // First, blank out exclusion phrases (words may be separated by any whitespace)
  let cleaned = text
    .replace(/returns\s+&\s+refunds/i, '')
    .replace(/returns\s+and\s+refunds/i, '')
    .replace(/refund\s+policies/i, '')
    .replace(/refund\s+policy/i, '');

  // Search for refund words as whole words (no letter or digit touching)
  // Words: refund(s|ed|ing)?, reversal, chargeback, money back, credited
  // "money back" has any whitespace between words
  const refundWordRe = /(?<![A-Za-z0-9])(?:refund(?:s|ed|ing)?|reversal|chargeback|money\s+back|credited)(?![A-Za-z0-9])/i;

  return refundWordRe.test(cleaned);
}
```
## Output
mentionsRefund("Refund policy | Refund policy") returns true; expected false. Likewise "Returns & refunds. Returns & refunds.".

## Diagnosis and fixes
1. The patterns that blank the ignored phrases have no g flag, so only the first occurrence of each is removed. Add the g flag to all four.
2. Replace each with " " (a space), not "", so the text on both sides is not joined.

## Context
Nothing else changes.

## Tests
packages/shared/src/receipt-check.test.ts: mentionsRefund, checkReceiptAmount

## Constraints
Do not read any file. No new top-level functions, constants or imports. No `any`. Pass write_function the code only, without FACTORY marker lines. Linear time.
