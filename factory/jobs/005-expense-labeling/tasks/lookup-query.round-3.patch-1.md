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
  // Step 1: Normalize and replace [number] with space
  let text = merchant.normalize("NFKC").replace(/\[number\]/g, " ");

  // Step 2: Split on whitespace, drop words with "@", then split on *, #, :
  const words = text
    .split(/\s+/)
    .filter((w) => !w.includes("@"))
    .flatMap((w) => w.split(/[*#:]/))
    .filter((w) => w !== "");

  // Helpers for step 3
  const monthNames = /^(january?|february?|march?|april?|may|june?|july?|august?|sept(ember)?|october?|november?|december?)\.?$/i;
  const isMoneyMarker = (w: string): boolean =>
    /\p{Sc}/u.test(w) || /^(usd|eur|gbp|cad)$/i.test(w);

  const isMonthGlued = (w: string): boolean =>
    monthNames.test(w.replace(/\p{Nd}/gu, "")) && /\p{Nd}/u.test(w);

  // Step 3: Drop words with digits if conditions hold
  const toDrop = new Set<number>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!/\p{Nd}/u.test(w)) continue;

    // a. 3 or more digits
    if ((w.match(/\p{Nd}/gu) || []).length >= 3) {
      toDrop.add(i);
      continue;
    }

    // b. two digits with only non-letter, non-digit between them
    if (/\p{Nd}[^\p{L}\p{Nd}]+\p{Nd}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // c. currency sign
    if (/\p{Sc}/u.test(w)) {
      toDrop.add(i);
      continue;
    }

    // d. month glued to a number
    if (isMonthGlued(w)) {
      toDrop.add(i);
      continue;
    }

    // e. neighbor is month name or money marker
    if (i > 0 && (monthNames.test(words[i - 1]) || isMoneyMarker(words[i - 1]))) {
      toDrop.add(i);
      continue;
    }
    if (i < words.length - 1 && (monthNames.test(words[i + 1]) || isMoneyMarker(words[i + 1]))) {
      toDrop.add(i);
      continue;
    }
  }

  words = words.filter((_, i) => !toDrop.has(i));

  // Step 4: If more than 3 digits total, drop every word with a digit
  const totalDigits = words.reduce(
    (count, w) => count + (w.match(/\p{Nd}/gu) || []).length,
    0,
  );
  if (totalDigits > 3) {
    words = words.filter((w) => !/\p{Nd}/u.test(w));
  }

  // Join and check for letters
  const result = words.join(" ");
  if (!/\p{L}/u.test(result)) {
    return "";
  }
  return result;
}
```

## Failure
tsc: "Cannot assign to 'words' because it is a constant"; "Argument of type 'string | undefined' is not assignable" for words[i], words[i-1], words[i+1], w. Every lookupQuery test fails.

## Diagnosis
words is const but reassigned. noUncheckedIndexedAccess makes indexed reads possibly undefined. The month regex is also wrong: "january?" does not match "jan", "december?" does not match "dec".

## Fixes
1. Declare `let words` (and keep `const text`).
2. Use `const w = words[i]!;`, `words[i - 1]!`, `words[i + 1]!`.
3. monthNames = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i
4. isMonthGlued: has a digit, and monthNames.test(w.replace(/\p{Nd}+(st|nd|rd|th)?/giu, "")).

## Context
None needed.

## Tests
describe("lookupQuery") in packages/server/src/lookup.test.ts

## Constraints
Use only the imports already in the file; keep the signature and doc comment exactly.
