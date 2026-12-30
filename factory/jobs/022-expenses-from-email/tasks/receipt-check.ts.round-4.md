target: packages/shared/src/receipt-check.ts
markers: marker-before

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
 * 5. If the marker is "usd" or "dollar", the whitespace character of step 2 was "\n" or "\r", and
 *    the whole marker trails a number on its own line (the text just before the marker is a digit,
 *    or a digit and one whitespace character other than "\n" or "\r"), then the marker belongs to
 *    that number: currency is null. "1.00 USD\n45.00" and "1.00 $\n45.00" give null;
 *    "Total USD\n45.00" gives "usd". A "foreign" marker is kept.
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
  if (i > 0 && /\s/.test(text.charAt(i - 1))) {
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

  return { currency, credit };
}
```

## Context
Everything needed is here. Do NOT read any file. FOREIGN_DOLLAR_PREFIXES, FOREIGN_CODES and the type
Currency ("usd" | "dollar" | "foreign") already exist in the target file.

## Diagnosis
Step 5 of the doc comment is new and not implemented: a USD or "$" marker that ends the line above,
after that line's own number, is wrongly given to the number below ("1.00 USD\n45.00").

## Fixes
1. In step 2, remember whether the skipped whitespace character was "\n" or "\r".
2. After the marker is found, if currency is "usd" or "dollar" and a line break was skipped, test a
   short slice ending at markerStart (2 characters are enough) with /\d[^\S\r\n]?$/ and, if it
   matches, set currency to null. markerStart may be 0.

## Tests
`checkReceiptAmount` and `markerBefore` in packages/shared/src/receipt-check.test.ts.

## Constraints
No new imports, no new functions. Keep the signature and the doc comment. Constant cost.
