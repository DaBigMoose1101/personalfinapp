// Checks a receipt's amount against the cleaned email text. Pure, no zod, linear time: never use a
// pattern that can backtrack quadratically, and never rescan the whole text once per match.

/** Uppercase currency codes that are not US dollars. */
export const FOREIGN_CODES: readonly string[] = [
  "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CNY", "INR", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK",
  "HUF", "MXN", "BRL", "SGD", "HKD", "TWD", "KRW", "THB", "ILS", "ZAR", "AED", "TRY", "PHP",
];
/** Letters that, run onto "$", make it another country's dollar. */
export const FOREIGN_DOLLAR_PREFIXES: readonly string[] = [
  "C", "CA", "CAD", "A", "AU", "AUD", "NZ", "NZD", "HK", "HKD", "S", "SG", "SGD", "R", "MX", "MXN", "NT",
];
/** Codes of other dollars: any of them in the text makes a bare "$" unclear. */
export const DOLLAR_CODES: readonly string[] = ["CAD", "AUD", "NZD", "HKD", "SGD", "TWD", "MXN"];

export type AmountCheck = "ok" | "missing" | "not-usd" | "refund";
/** A number found in text. `start` and `end` are string indexes, `end` exclusive. */
export type FoundNumber = { cents: number; start: number; end: number; twoDecimals: boolean };
/** A currency marker next to a number. "dollar" is a bare "$". */
export type Currency = "usd" | "dollar" | "foreign";
/** What the whole email says about currencies. */
export type TextCurrencies = { bareDollarIsUsd: boolean; unmarkedIsUsd: boolean };
/** One place in a text where the amount stands. */
export type Occurrence = { start: number; usd: boolean; foreign: boolean; credit: boolean };

// FACTORY:BEGIN find-numbers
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
// FACTORY:END find-numbers

// FACTORY:BEGIN marker-before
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
// FACTORY:END marker-before

// FACTORY:BEGIN marker-after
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
// FACTORY:END marker-after

// FACTORY:BEGIN text-currencies
/**
 * What the whole text says about currencies. "Whole word" means no letter (\p{L}) touches it
 * ("USD25" still holds the word USD; "XUSD" does not). Codes are matched in uppercase only.
 * - prefixDollar: some "$" has, touching it on the left, a run of letters that is exactly one of
 *   FOREIGN_DOLLAR_PREFIXES;
 * - bareDollarIsUsd: not prefixDollar, and none of DOLLAR_CODES is a whole word in the text;
 * - hasForeign: prefixDollar, or a currency symbol (\p{Sc}) other than "$", or one of
 *   FOREIGN_CODES as a whole word;
 * - hasUsd: the text holds "$" or the whole word "USD";
 * - unmarkedIsUsd: hasUsd and not hasForeign.
 * Linear time: patterns such as /(?<![A-Za-z])(?:C|CA|...)\$/ with a fixed list are fine.
 */
export function textCurrencies(text: string): TextCurrencies {
  throw new Error("not implemented");
}
// FACTORY:END text-currencies

// FACTORY:BEGIN find-occurrences
/**
 * The places in `text` where the amount `cents` stands, in order. For each findNumbers(text) entry
 * with that cents value, take before = markerBefore(text, start) and after = markerAfter(text,
 * end). Then:
 * - foreign: before.currency or after is "foreign" (foreign beats USD);
 * - usd (only when not foreign): true if before.currency or after is "usd"; else if
 *   before.currency is "dollar", currencies.bareDollarIsUsd; else (no marker at all) the number
 *   has two decimals and currencies.unmarkedIsUsd;
 * - credit: before.credit.
 * A number with no marker at all AND no two decimals is not an occurrence (leave it out). Every
 * other match is one, even if it is neither usd nor foreign.
 */
export function findOccurrences(text: string, cents: number, currencies: TextCurrencies): Occurrence[] {
  throw new Error("not implemented");
}
// FACTORY:END find-occurrences

// FACTORY:BEGIN mentions-refund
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
// FACTORY:END mentions-refund

// FACTORY:BEGIN refund-mask
/**
 * A Uint8Array of body.length: 1 at every index of a line that has a refund word
 * (mentionsRefund(line)), or whose nearest non-blank line above has one; else 0. Lines are split at
 * "\n"; a blank line is empty after trim(). Call mentionsRefund once per line, never once per
 * position, so it is linear time.
 */
export function refundMask(body: string): Uint8Array {
  throw new Error("not implemented");
}
// FACTORY:END refund-mask

// FACTORY:BEGIN check-receipt-amount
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
// FACTORY:END check-receipt-amount
