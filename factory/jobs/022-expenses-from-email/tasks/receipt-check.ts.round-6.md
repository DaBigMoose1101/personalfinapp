target: packages/shared/src/receipt-check.ts
markers: marker-after

## Functions (current code)
```ts
/**
 * The currency marker just after the number that ends at `end` (exclusive): "usd", "foreign" or
 * null.
 * First: after at most one whitespace character other than "\n" or "\r", if the text matches
 * FOREIGN_WORD or FOREIGN_LOWER_CODE (both already exist), return "foreign", whatever follows.
 * The same-line limit is for that word test only. For every check below, skip one whitespace
 * character of ANY kind (/\s/, "\n" included) from `end`, so "22.50\nEUR" and "22.50\n€" are
 * "foreign".
 * Else the marker may touch the number or be one whitespace character (/\s/) away. It is:
 * - the whole run of ASCII letters "USD": "usd"; one of FOREIGN_CODES: "foreign" (look at no more
 *   than 4 letters; as a code, "EURX" is nothing);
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
  // Slice 32 characters from end for constant-cost lookup
  const slice = text.slice(end, end + 32);

  let j = 0;
  // Skip at most one same-line whitespace character
  if (j < slice.length && slice.charAt(j) !== '\n' && slice.charAt(j) !== '\r' && /\s/.test(slice.charAt(j))) {
    j += 1;
  }

  // Test FOREIGN_WORD and FOREIGN_LOWER_CODE on the rest of the slice
  if (j < slice.length) {
    const rest = slice.slice(j);
    if (FOREIGN_WORD.test(rest) || FOREIGN_LOWER_CODE.test(rest)) {
      return 'foreign';
    }
  }

  // If we skipped whitespace, check what's at the new position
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
      // Check if the whitespace before USD is a line break
      if (j > 0 && (slice.charAt(j - 1) === '\n' || slice.charAt(j - 1) === '\r')) {
        return null;
      }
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
Everything needed is here. Do NOT read any file. FOREIGN_CODES, FOREIGN_DOLLAR_PREFIXES, FOREIGN_WORD
and FOREIGN_LOWER_CODE already exist in the target file.

## Diagnosis
"$22.50\nEUR" returns null: after the word test, the position still skips only same-line whitespace, so
the character examined is the "\n" itself. The doc comment requires "foreign".

## Fixes
1. Keep the same-line skip only for the FOREIGN_WORD / FOREIGN_LOWER_CODE test.
2. For the symbol, "$" and code checks that follow, start from `end` again and skip one /\s/ character
   of any kind. The existing line-break check in the "USD" branch then applies and must keep returning null.

## Tests
`markerAfter` and `checkReceiptAmount` in packages/shared/src/receipt-check.test.ts.

## Constraints
No new imports, functions or constants. Keep the signature and doc comment. Constant cost.
