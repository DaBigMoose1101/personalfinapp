target: packages/shared/src/email-text.ts
markers: normalize-email-space, mask-links, mask-email-numbers, clean-email-text, clean-email-line

## Functions

```ts
// FACTORY:BEGIN normalize-email-space
/**
 * Step 1 of cleanEmailText. In order:
 * - "\r\n" and "\r" become "\n";
 * - every other control, format, surrogate, line separator or paragraph separator character
 *   (\p{Cc} \p{Cf} \p{Cs} \p{Zl} \p{Zp}, but NOT "\n") becomes one space each;
 * - each run of whitespace other than "\n" becomes one space;
 * - every line is trimmed (no space just before or after a "\n");
 * - 3 or more "\n" in a row become 2;
 * - the whole result is trimmed.
 * Use regular expressions that cannot backtrack quadratically: collapse the runs first
 * (/[^\S\n]+/g), then remove the single spaces around "\n" (/ ?\n ?/g).
 */
export function normalizeEmailSpace(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END normalize-email-space

// FACTORY:BEGIN mask-links
/**
 * Step 2: link addresses become "[link]". Work token by token, where a token is a maximal run
 * of characters that are not whitespace, "<", ">" or '"' (text.replace(/[^\s<>"]+/g, ...)).
 * In a token, find the earliest index where a link starts; the token from there to its end
 * becomes "[link]" and what is before stays. A link starts at:
 * a) a scheme followed by "://": /(?<![A-Za-z0-9+.-])[A-Za-z0-9+.-]+:\/\//
 * b) "www.", "mailto:" or "tel:" (any case), not preceded by a letter or digit (\p{L} \p{N})
 *    and followed by at least one more character;
 * c) a bare domain directly followed by "/", "?" or "#", optionally with a port (":" and 1 to
 *    5 digits) in between. To find it, take each maximal run of [\p{L}\p{M}\p{N}_.-] (use the
 *    lookbehind (?<![\p{L}\p{M}\p{N}_.-]) so the scan stays linear), check what follows the run,
 *    split the run on ".", and require a last label of 2 or more letters (\p{L}) with a
 *    non-empty label before it. The link starts where the run's last unbroken chain of
 *    non-empty labels starts.
 * "Total $12.00<https://a.co/x>" gives "Total $12.00<[link]>". "Amazon.com", "and/or",
 * "$12.00/month", "Tel: 555" and "Hotel:Ritz" stay as they are. Never a regular expression with
 * nested quantifiers that can backtrack: the input can be 512 KiB.
 */
export function maskLinks(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END mask-links

// FACTORY:BEGIN mask-email-numbers
/**
 * Step 3: eight or more decimal digits (\p{Nd}), perhaps split by single spaces or hyphens,
 * become "[number]", except whole dates. For each match of /\p{Nd}(?:[ -]?\p{Nd})+/gu (a "run"):
 * split the run on whole dates, keeping them (String.split with one capturing group). A whole
 * date is YYYY-MM-DD or MM-DD-YYYY in ASCII digits, year 19xx or 20xx, month 01-12, day 01-31,
 * preceded by the start of the run or a space and followed by the end of the run or a space.
 * The dates stay as they are; in each other piece, replace
 * /\p{Nd}(?:[ -]?\p{Nd}){7,}/gu with "[number]".
 * So "2026-12-30", "12-30-2026" and "2026-12-30 14:05" stay, "12345678" and "1234-5678" become
 * "[number]", and "1234567" stays.
 */
export function maskEmailNumbers(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END mask-email-numbers

// FACTORY:BEGIN clean-email-text
/**
 * The cleaned text: normalizeEmailSpace, then maskLinks, then maskEmailNumbers, then cut to
 * `max` code points (never splitting a surrogate pair). `truncated` is true only if the cut
 * removed something. No try/catch: a failure throws.
 */
export function cleanEmailText(text: string, max: number): { text: string; truncated: boolean } {
  throw new Error("not implemented");
}
// FACTORY:END clean-email-text

// FACTORY:BEGIN clean-email-line
/** One line: every "\r\n", "\r" or "\n" becomes a space, then cleanEmailText(..., 200).text. */
export function cleanEmailLine(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END clean-email-line
```

## Context
Text is up to 512 KiB of untrusted email. Every step must be linear: no regular expression may be able to backtrack over a long run from every start position (use lookbehinds so a run is only tried from its first character). packages/shared/src/bank-text.ts is a similar but simpler cleaner.

## Tests
packages/shared/src/email-text.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
