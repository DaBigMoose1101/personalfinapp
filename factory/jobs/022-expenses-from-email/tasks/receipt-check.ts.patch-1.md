target: packages/shared/src/receipt-check.ts
markers: text-currencies, marker-before, marker-after

## Functions (current code)
```ts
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
  // Check for prefixDollar: "$" with a run of letters touching it on the left that is exactly one of FOREIGN_DOLLAR_PREFIXES
  let prefixDollar = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '$') {
      // Look back at most 4 letters
      let j = i - 1;
      let prefix = '';
      while (j >= 0 && j >= i - 4 && /[A-Za-z]/.test(text[j])) {
        prefix = text[j] + prefix;
        j -= 1;
      }
      if (FOREIGN_DOLLAR_PREFIXES.includes(prefix)) {
        prefixDollar = true;
        break;
      }
    }
  }

  // Check for DOLLAR_CODES as whole words
  let hasDollarCode = false;
  for (let i = 0; i < text.length; i++) {
    if (/[A-Za-z]/.test(text[i]) && i >= 3) {
      const code = text.slice(i - 3, i + 1);
      if (DOLLAR_CODES.includes(code)) {
        // Check whole word: no letter before or after
        const beforeOk = i === 3 || !/[A-Za-z]/.test(text[i - 4]);
        const afterOk = i + 1 >= text.length || !/[A-Za-z]/.test(text[i + 1]);
        if (beforeOk && afterOk) {
          hasDollarCode = true;
          break;
        }
      }
    }
  }

  // Check for FOREIGN_CODES as whole words
  let hasForeignCode = false;
  for (let i = 0; i < text.length; i++) {
    if (/[A-Za-z]/.test(text[i]) && i >= 3) {
      const code = text.slice(i - 3, i + 1);
      if (FOREIGN_CODES.includes(code)) {
        const beforeOk = i === 3 || !/[A-Za-z]/.test(text[i - 4]);
        const afterOk = i + 1 >= text.length || !/[A-Za-z]/.test(text[i + 1]);
        if (beforeOk && afterOk) {
          hasForeignCode = true;
          break;
        }
      }
    }
  }

  // Check for currency symbol other than "$"
  let hasForeignSymbol = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '$' && /\p{Sc}/u.test(text[i])) {
      hasForeignSymbol = true;
      break;
    }
  }

  // Check for "$" anywhere
  let hasDollar = text.includes('$');

  // Check for "USD" as whole word
  let hasUsdWord = false;
  for (let i = 0; i < text.length; i++) {
    if (i >= 2 && text[i - 2] === 'U' && text[i - 1] === 'S' && text[i] === 'D') {
      const beforeOk = i === 2 || !/[A-Za-z]/.test(text[i - 3]);
      const afterOk = i + 1 >= text.length || !/[A-Za-z]/.test(text[i + 1]);
      if (beforeOk && afterOk) {
        hasUsdWord = true;
        break;
      }
    }
  }

  const hasForeign = prefixDollar || hasForeignCode || hasForeignSymbol;
  const hasUsd = hasDollar || hasUsdWord;
  const bareDollarIsUsd = !prefixDollar && !hasDollarCode;
  const unmarkedIsUsd = hasUsd && !hasForeign;

  return { bareDollarIsUsd, unmarkedIsUsd };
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
  let credit = false;
  let i = start;

  // Step 1: check for minus before the number
  if (i > 0 && (text[i - 1] === '-' || text[i - 1] === '\u2212')) {
    credit = true;
    i -= 1;
  }

  // Step 2: check for one whitespace character
  if (i > 0 && /\s/.test(text[i - 1])) {
    i -= 1;
  }

  // Step 3: look at what ends at index i
  let currency: Currency | null = null;
  let markerStart = -1;

  if (i > 0 && text[i - 1] === '$') {
    // Look back at most 4 letters touching "$" on the left
    let j = i - 2;
    let prefix = '';
    while (j >= 0 && j >= i - 5 && /[A-Za-z]/.test(text[j])) {
      prefix = text[j] + prefix;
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
  } else if (i > 0 && /\p{Sc}/u.test(text[i - 1])) {
    currency = 'foreign';
    markerStart = i - 1;
  } else {
    // Look for a run of ASCII letters ending at index i
    let j = i - 1;
    while (j >= 0 && j >= i - 4 && /[A-Za-z]/.test(text[j])) {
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
    if (text[markerStart - 1] === '-' || text[markerStart - 1] === '\u2212') {
      credit = true;
    }
  }

  return { currency, credit };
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
  // Slice a short piece from end (at most 12 chars) for constant-cost lookup
  const slice = text.slice(end, end + 12);

  let j = 0;
  // Skip at most one whitespace character
  if (j < slice.length && /\s/.test(slice[j])) {
    j += 1;
  }

  if (j >= slice.length) return null;

  const ch = slice[j];

  // Check for currency symbol other than "$"
  if (ch !== '$' && /\p{Sc}/u.test(ch)) {
    // Check if a digit follows the marker
    let k = j + 1;
    // Skip one whitespace and/or one minus
    if (k < slice.length && /\s/.test(slice[k])) k += 1;
    if (k < slice.length && (slice[k] === '-' || slice[k] === '\u2212')) k += 1;
    if (k < slice.length && /\d/.test(slice[k])) return null;
    return 'foreign';
  }

  // Check for "$"
  if (ch === '$') {
    // Plain "$" is nothing, but check if a digit follows
    let k = j + 1;
    if (k < slice.length && /\s/.test(slice[k])) k += 1;
    if (k < slice.length && (slice[k] === '-' || slice[k] === '\u2212')) k += 1;
    if (k < slice.length && /\d/.test(slice[k])) return null;
    return null;
  }

  // Check for letters (USD or FOREIGN_CODES or FOREIGN_DOLLAR_PREFIXES + "$")
  if (/[A-Za-z]/.test(ch)) {
    // Look at no more than 4 letters
    let k = j;
    while (k < slice.length && k < j + 4 && /[A-Za-z]/.test(slice[k])) {
      k += 1;
    }
    const letters = slice.slice(j, k);

    // Check for FOREIGN_DOLLAR_PREFIXES followed by "$"
    if (FOREIGN_DOLLAR_PREFIXES.includes(letters) && k < slice.length && slice[k] === '$') {
      // Check if a digit follows the marker
      let m = k + 1;
      if (m < slice.length && /\s/.test(slice[m])) m += 1;
      if (m < slice.length && (slice[m] === '-' || slice[m] === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice[m])) return null;
      return 'foreign';
    }

    // Check for "USD" or FOREIGN_CODES
    if (letters === 'USD') {
      // Check if a digit follows the marker
      let m = k;
      if (m < slice.length && /\s/.test(slice[m])) m += 1;
      if (m < slice.length && (slice[m] === '-' || slice[m] === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice[m])) return null;
      return 'usd';
    }
    if (FOREIGN_CODES.includes(letters)) {
      // Check if a digit follows the marker
      let m = k;
      if (m < slice.length && /\s/.test(slice[m])) m += 1;
      if (m < slice.length && (slice[m] === '-' || slice[m] === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice[m])) return null;
      return 'foreign';
    }

    // Letters don't match any known code
    return null;
  }

  return null;
}

```
## Output
textCurrencies("amounts in AUD"): expected bareDollarIsUsd false, got true.
textCurrencies("$5 or 4 EUR"): expected unmarkedIsUsd false, got true.
checkReceiptAmount("Prices in CAD", "Total $22.50", 2250): expected "not-usd", got "ok".
tsc: in markerBefore and markerAfter, TS2345 "Argument of type 'string | undefined' is not assignable to parameter of type 'string'" wherever text[x] or slice[x] is passed to RegExp.test.

## Diagnosis and fixes
1. textCurrencies: it takes text.slice(i - 3, i + 1), which is FOUR characters, so no three-letter code ever matches. Much simpler: use regexes with fixed alternations, e.g. new RegExp(`(?<!\\p{L})(?:${DOLLAR_CODES.join("|")})(?!\\p{L})`, "u").test(text), the same with FOREIGN_CODES, and /(?<!\p{L})USD(?!\p{L})/u for the word USD. "No letter" means \p{L}. /[^$\P{Sc}]/u matches a currency symbol other than "$".
2. markerBefore, markerAfter: tsconfig has noUncheckedIndexedAccess, so text[x] is string | undefined. Use text.charAt(x) / slice.charAt(x) (returns "" when out of range) everywhere instead of indexing. Keep the behaviour otherwise; all their tests pass.

## Tests
packages/shared/src/receipt-check.test.ts

## Constraints
No new top-level functions, constants or imports. No `any`. Linear time on 512 KiB of hostile text.
