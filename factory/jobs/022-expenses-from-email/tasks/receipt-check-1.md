target: packages/shared/src/receipt-check.ts
markers: find-numbers, marker-before, marker-after

## Functions
```ts
/**
 * Every number in `text`, in order. A candidate is a maximal run matched by the
 * pattern \d+(?:[.,]\d+)* with the g flag (ASCII digits). It is a number only if the WHOLE run matches
 * ^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$ (plain digits or correct comma groups, then
 * optionally "." and exactly two digits); otherwise the whole run is skipped, so "22,50",
 * "1.234,56", "12.345" and "1.5" give nothing (never a part of them).
 * cents: whole numbers are dollars ("45" is 4500, "1,234.56" is 123456). Use integer arithmetic:
 * remove "," and ".", append "00" when there are no decimals, then Number(). Skip a run whose
 * value is not a safe integer. twoDecimals says whether it had the "." and two digits.
 */
export function findNumbers(text: string): FoundNumber[] {
  throw new Error("not implemented");
}

/**
 * The currency marker just before the number that starts at `start`, and whether the amount is
 * written as a credit. Returns { currency: Currency | null, credit: boolean }.
 * A minus is "-" or "\u2212". Steps, with i = start:
 * 1. if text[i-1] is a minus: credit = true, i -= 1.
 * 2. if text[i-1] is one whitespace character (/\s/): i -= 1. Only one.
 * 3. Now look at what ends at index i:
 *    - "$": look at the run of ASCII letters touching it on the left (look back at most 4
 *      letters; never scan further). If that run is exactly one of FOREIGN_DOLLAR_PREFIXES:
 *      "foreign". Else if it is exactly "US": "usd". Else "dollar" (other letters are ignored,
 *      so "Total$5" is "dollar").
 *    - any other currency symbol (/\p{Sc}/u): "foreign".
 *    - a run of letters that is exactly "USD": "usd"; exactly one of FOREIGN_CODES: "foreign".
 *      The run must be the whole word ("XEUR" is nothing). Look back at most 4 letters.
 *    - otherwise null.
 * 4. If a marker was found, and the character just before the whole marker (before the "$" and
 *    before its prefix letters "US", "CA"..., or before the code) is a minus: credit = true.
 *    When the "$" has other, ignored letters before it, check the character just before "$".
 * credit from step 1 stays true even when no marker is found. Cost does not depend on the
 * length of `text`.
 */
export function markerBefore(text: string, start: number): { currency: Currency | null; credit: boolean } {
  throw new Error("not implemented");
}

/**
 * The currency marker just after the number that ends at `end` (exclusive): "usd", "foreign" or
 * null. The marker may touch the number or be one whitespace character (/\s/) away. It is:
 * - the whole run of ASCII letters "USD": "usd"; one of FOREIGN_CODES: "foreign" (look at no more
 *   than 4 letters; "EUROS" is nothing);
 * - a currency symbol (/\p{Sc}/u) other than "$": "foreign";
 * - letters that are one of FOREIGN_DOLLAR_PREFIXES followed at once by "$" (as in "5.00 C$"):
 *   "foreign".
 * A plain "$" after a number is nothing. But if a digit follows the marker (touching, or after
 * one whitespace character and/or one minus "-" or "\u2212"), the marker belongs to that next
 * number: return null. Cost does not depend on the length of `text` (slice a short piece from
 * `end`, for example 12 characters).
 */
export function markerAfter(text: string, end: number): "usd" | "foreign" | null {
  throw new Error("not implemented");
}

```
## Context
Constants and types are at the top of packages/shared/src/receipt-check.ts.

## Tests
packages/shared/src/receipt-check.test.ts: the describe block named after each function.

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess. Linear time: the input may be 512 KiB of hostile text, so no regex that backtracks quadratically (avoid patterns like /x\s*$/ run over the whole text, and never rescan from the start per match).
