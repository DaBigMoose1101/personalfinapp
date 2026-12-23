target: packages/server/src/lookup.ts
markers: lookup-query

## Functions (current code)
```ts
/**
 * The text to send for a cleaned merchant name, with amounts, dates and account numbers inside the
 * name taken out. A "digit" is any /\p{Nd}/u character. In order:
 * 1. merchant.normalize("NFKC"); replace every "[number]" with a space.
 * 2. Split on whitespace and drop words that contain "@". In the rest, treat "*", "#" and ":" as
 *    spaces too (split again).
 * 3. Drop a word that has a digit if any of these holds (check neighbors in the list from step 2,
 *    before anything is dropped by this step):
 *    a. it has 3 or more digits;
 *    b. two of its digits have only non-letter, non-digit characters between them
 *       (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u): 5.99, 12/25, 12_34;
 *    c. it has a currency sign (/\p{Sc}/u);
 *    d. it is a month glued to a number: DEC25, 25DEC, 1st-style endings included (25thDec);
 *    e. the word before or after it is a month name or a money marker (has a currency sign, or is
 *       USD, EUR, GBP or CAD, ignoring case).
 *    Month names, ignoring case, the whole word with an optional final ".": jan(uary), feb(ruary),
 *    mar(ch), apr(il), may, jun(e), jul(y), aug(ust), sep, sept(ember), oct(ober), nov(ember),
 *    dec(ember). So "Market" is not a month.
 * 4. If the words left hold more than 3 digits altogether, drop every word that has a digit.
 * Words without digits are kept. Join with one space. Returns "" if the result has no letter
 * (/\p{L}/u).
 */
export function lookupQuery(merchant: string): string {
  let result = merchant;
  // Remove every "[number]"
  result = result.replace(/\[number\]/g, "");
  // Remove every whitespace-separated word that contains "@"
  result = result.replace(/\S*@\S*/g, "");
  // Remove every match of /\d(?:[ .-]?\d){3,}/g
  result = result.replace(/\d(?:[ .-]?\d){3,}/g, "");
  // Collapse whitespace runs to one space and trim
  result = result.replace(/\s+/g, " ").trim();
  // Return "" if no letter remains
  if (!/\p{L}/u.test(result)) {
    return "";
  }
  return result;
}
```

## Task
Rewrite the body to follow the new doc comment exactly; the current body is the old, weaker rule.

## Context
None needed. Use the u flag on every regex with \p{...}.

## Tests
packages/server/src/lookup.test.ts, describe("lookupQuery") and describe("lookupMerchant")

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions and constants inside the body are fine). Keep the signature exactly. Keep the doc comment as it is.
