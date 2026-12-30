target: packages/shared/src/receipt-check.ts
markers: marker-before, marker-after

## Functions (current code)
```ts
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
 * 5. Spaced prefix: when the marker is a "$" with no letters touching it, one whitespace character
 *    other than "\n" or "\r" is just before the "$", and the whole word (no \p{L} before it) before
 *    that space is exactly one of SPACED_DOLLAR_PREFIXES, the currency is "foreign" and the whole
 *    marker starts at that word (for the minus check of step 4). "AU $5", "C $5" are "foreign";
 *    "Plan A $5" and "US $5" stay "dollar". Look back at most 4 letters.
 * 6. If the whitespace character of step 2 was "\n" or "\r" and the currency is "usd" or "dollar",
 *    currency is null: a USD marker on another line never belongs to the number ("Total USD\n45.00"
 *    and "$\n45.00" give null). A "foreign" marker is kept.
 * credit from step 1 stays true even when no marker is found. Cost does not depend on the
 * length of `text`.
 */
export function markerBefore(text: string, start: number): { currency: Currency | null; credit: boolean } {
  let credit = false;
  let i = start;

  // Step 1: check for minus before the number
  if (i > 0 && (text.charAt(i - 1) === '-' || text.charAt(i - 1) === '\u2212')) {
    credit = true;
    i -= 1;
  }

  // Step 2: check for one whitespace character
  let lineBreakSkipped = false;
  if (i > 0 && /\s/.test(text.charAt(i - 1))) {
    if (text.charAt(i - 1) === '\n' || text.charAt(i - 1) === '\r') {
      lineBreakSkipped = true;
    }
    i -= 1;
  }

  // Step 3: look at what ends at index i
  let currency: Currency | null = null;
  let markerStart = -1;

  if (i > 0 && text.charAt(i - 1) === '$') {
    // Look back at most 4 letters touching "$" on the left
    let j = i - 2;
    let prefix = '';
    while (j >= 0 && j >= i - 5 && /[A-Za-z]/.test(text.charAt(j))) {
      prefix = text.charAt(j) + prefix;
      j -= 1;
    }
    if (FOREIGN_DOLLAR_PREFIXES.includes(prefix)) {
      currency = 'foreign';
      markerStart = j + 1;
    } else if (prefix === 'US') {
      currency = 'usd';
      markerStart = j + 1;
    } else {
      currency = 'dollar';
      markerStart = i - 1;
    }
  } else if (i > 0 && /\p{Sc}/u.test(text.charAt(i - 1))) {
    currency = 'foreign';
    markerStart = i - 1;
  } else {
    // Look for a run of ASCII letters ending at index i
    let j = i - 1;
    while (j >= 0 && j >= i - 4 && /[A-Za-z]/.test(text.charAt(j))) {
      j -= 1;
    }
    const code = text.slice(j + 1, i);
    if (code === 'USD') {
      currency = 'usd';
      markerStart = j + 1;
    } else if (FOREIGN_CODES.includes(code)) {
      currency = 'foreign';
      markerStart = j + 1;
    }
  }

  // Step 4: if a marker was found, check for minus before the whole marker
  if (currency !== null && markerStart > 0) {
    if (text.charAt(markerStart - 1) === '-' || text.charAt(markerStart - 1) === '\u2212') {
      credit = true;
    }
  }

  // Step 5: if marker is "usd" or "dollar" and a line break was skipped,
  // check if it trails a number on its own line
  if (
    (currency === 'usd' || currency === 'dollar') &&
    lineBreakSkipped &&
    markerStart >= 0
  ) {
    const checkStart = Math.max(0, markerStart - 2);
    const slice = text.slice(checkStart, markerStart);
    if (/\d[^\S\r\n]?$/.test(slice)) {
      currency = null;
    }
  }

  return { currency, credit };
}

/**
 * The currency marker just after the number that ends at `end` (exclusive): "usd", "foreign" or
 * null.
 * First: after at most one whitespace character other than "\n" or "\r", if the text matches
 * FOREIGN_WORD or FOREIGN_LOWER_CODE (both already exist), return "foreign", whatever follows.
 * Else the marker may touch the number or be one whitespace character (/\s/) away. It is:
 * - the whole run of ASCII letters "USD": "usd"; one of FOREIGN_CODES: "foreign" (look at no more
 *   than 4 letters; "EUROS" is nothing);
 * - a currency symbol (/\p{Sc}/u) other than "$": "foreign";
 * - letters that are one of FOREIGN_DOLLAR_PREFIXES followed at once by "$" (as in "5.00 C$"):
 *   "foreign".
 * A plain "$" after a number is nothing. But if a digit follows the marker ON THE SAME LINE
 * (touching, or after one whitespace character other than "\n" or "\r" and/or one minus "-" or
 * "\u2212"), the marker belongs to that next number: return null. A line break between the marker
 * and the digit keeps the marker with this number ("22.50 EUR\n1 item" is "foreign").
 * A USD marker on another line never belongs to the number: if the whitespace before "USD" is "\n"
 * or "\r", return null instead of "usd" ("22.50\nUSD" is null; "22.50\nEUR" stays "foreign"). Cost does not depend on the length of `text` (slice a short piece from
 * `end`, for example 32 characters).
 */
export function markerAfter(text: string, end: number): "usd" | "foreign" | null {
  // Slice a short piece from end (at most 12 chars) for constant-cost lookup
  const slice = text.slice(end, end + 12);

  let j = 0;
  // Skip at most one whitespace character (between number and marker)
  if (j < slice.length && /\s/.test(slice.charAt(j))) {
    j += 1;
  }

  if (j >= slice.length) return null;

  const ch = slice.charAt(j);

  // Helper to check if a digit follows the marker on the same line
  const hasDigitAfter = (pos: number): boolean => {
    let k = pos;
    // Skip one whitespace character other than \n or \r
    if (k < slice.length && /[^\S\r\n]/.test(slice.charAt(k))) k += 1;
    // Skip one minus
    if (k < slice.length && (slice.charAt(k) === '-' || slice.charAt(k) === '\u2212')) k += 1;
    // Check for digit
    if (k < slice.length && /\d/.test(slice.charAt(k))) return true;
    return false;
  };

  // Check for currency symbol other than "$"
  if (ch !== '$' && /\p{Sc}/u.test(ch)) {
    if (hasDigitAfter(j + 1)) return null;
    return 'foreign';
  }

  // Check for "$"
  if (ch === '$') {
    if (hasDigitAfter(j + 1)) return null;
    return null;
  }

  // Check for letters (USD or FOREIGN_CODES or FOREIGN_DOLLAR_PREFIXES + "$")
  if (/[A-Za-z]/.test(ch)) {
    // Look at no more than 4 letters
    let k = j;
    while (k < slice.length && k < j + 4 && /[A-Za-z]/.test(slice.charAt(k))) {
      k += 1;
    }
    const letters = slice.slice(j, k);

    // Check for FOREIGN_DOLLAR_PREFIXES followed by "$"
    if (FOREIGN_DOLLAR_PREFIXES.includes(letters) && k < slice.length && slice.charAt(k) === '$') {
      if (hasDigitAfter(k + 1)) return null;
      return 'foreign';
    }

    // Check for "USD" or FOREIGN_CODES
    if (letters === 'USD') {
      if (hasDigitAfter(k)) return null;
      return 'usd';
    }
    if (FOREIGN_CODES.includes(letters)) {
      if (hasDigitAfter(k)) return null;
      return 'foreign';
    }

    // Letters don't match any known code
    return null;
  }

  return null;
}
```

## Context
Everything needed is here. Do NOT read any file. These already exist in the target file:
```ts
/** Uppercase currency codes that are not US dollars. */
export const FOREIGN_CODES: readonly string[] = [
  "EUR", "GBP", "CAD", "AUD", "NZD", "JPY", "CNY", "INR", "CHF", "SEK", "NOK", "DKK", "PLN", "CZK",
  "HUF", "MXN", "BRL", "SGD", "HKD", "TWD", "KRW", "THB", "ILS", "ZAR", "AED", "TRY", "PHP",
  "ARS", "BBD", "BMD", "BND", "BSD", "BZD", "CLP", "COP", "CVE", "DOP", "FJD", "GYD", "JMD",
  "KYD", "LRD", "NAD", "SBD", "SRD", "TTD", "UYU", "XCD",
];
/** Letters that, run onto "$", make it another country's dollar. */
export const FOREIGN_DOLLAR_PREFIXES: readonly string[] = [
  "C", "CA", "CAD", "A", "AU", "AUD", "NZ", "NZD", "HK", "HKD", "S", "SG", "SGD", "R", "MX", "MXN", "NT",
];
/** Codes of other dollars: any of them in the text makes a bare "$" unclear. */
export const DOLLAR_CODES: readonly string[] = [
  "CAD", "AUD", "NZD", "HKD", "SGD", "TWD", "MXN",
  "ARS", "BBD", "BMD", "BND", "BSD", "BZD", "CLP", "COP", "CVE", "DOP", "FJD", "GYD", "JMD",
  "KYD", "LRD", "NAD", "SBD", "SRD", "TTD", "UYU", "XCD",
];
/**
 * Prefixes that still make a "$" foreign with one space between ("AU $5"), for that amount only.
 * "A", "S" and "R" are left out: "Plan A $5" is ordinary text.
 */
const SPACED_DOLLAR_PREFIXES: readonly string[] = FOREIGN_DOLLAR_PREFIXES.filter((p) => !["A", "S", "R"].includes(p));
/**
 * A foreign currency's name at the start of a string, any letter case. "pound" and "real" are left
 * out, so that "$5.00 pound cake" and "$5.00 real value" pass.
 */
const FOREIGN_WORD = /^(?:pesos?|euros?|pounds|yen|yuan|rupees?|reais|krona|kronor|krone|kroner|francs?|(?:canadian|australian|singapore|hong[^\S\r\n]+kong)[^\S\r\n]+dollars?)(?!\p{L})/iu;
/** A lower-case currency code at the start of a string. Upper-case codes have their own rules. */
const FOREIGN_LOWER_CODE = /^(?:cad|aud|eur|gbp|mxn)(?!\p{L})/u;

```

## Diagnosis
The doc comments are already updated; the code does not yet do what they now say.

## Fixes
1. markerBefore: implement the new step 5 (spaced prefix, only when the prefix run touching "$" is
   empty) and replace the old line-break handling with step 6 (any "usd" or "dollar" marker across
   a line break gives null; no digit test any more).
2. markerAfter: before anything else, skip at most one same-line whitespace character and test
   FOREIGN_WORD and FOREIGN_LOWER_CODE on the rest of the slice; make the slice 32 characters.
3. markerAfter: return null instead of "usd" when the whitespace skipped before "USD" is a line break.

## Tests
`checkReceiptAmount`, `markerBefore` and `markerAfter` in packages/shared/src/receipt-check.test.ts.

## Constraints
No new imports, no new functions or constants. Keep the signatures and doc comments. Constant cost.
