// Makes bank text safe to hand to an agent. No zod.

// FACTORY:BEGIN clean-bank-text
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * Never throws.
 */
export function cleanBankText(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END clean-bank-text
