target: packages/shared/src/receipt-check.ts
markers: text-currencies, find-occurrences

## Functions (current code)
```ts
/**
 * Whether a "$" without a prefix means US dollars in this text. "Whole word" means no letter
 * (\p{L}) touches it ("USD25" still holds the word USD; "XUSD" does not). Codes are matched in
 * uppercase only.
 * bareDollarIsUsd is true unless some "$" has, touching it on the left, a run of letters that is
 * exactly one of FOREIGN_DOLLAR_PREFIXES, or one of DOLLAR_CODES is a whole word in the text.
 * Returns { bareDollarIsUsd } and nothing else.
 * Linear time: patterns such as /(?<![A-Za-z])(?:C|CA|...)\$/ with a fixed list are fine.
 */
export function textCurrencies(text: string): TextCurrencies {
  // Check for prefixDollar: "$" with a run of letters touching it on the left that is exactly one of FOREIGN_DOLLAR_PREFIXES
  const prefixDollarRe = new RegExp(`(?<!\\p{L})(?:${FOREIGN_DOLLAR_PREFIXES.join("|")})\\$`, "u");
  const prefixDollar = prefixDollarRe.test(text);

  // Check for DOLLAR_CODES as whole words
  const dollarCodeRe = new RegExp(`(?<!\\p{L})(?:${DOLLAR_CODES.join("|")})(?!\\p{L})`, "u");
  const hasDollarCode = dollarCodeRe.test(text);

  // Check for FOREIGN_CODES as whole words
  const foreignCodeRe = new RegExp(`(?<!\\p{L})(?:${FOREIGN_CODES.join("|")})(?!\\p{L})`, "u");
  const hasForeignCode = foreignCodeRe.test(text);

  // Check for currency symbol other than "$"
  // [^\$\P{Sc}] matches characters that are currency symbols but not "$"
  const foreignSymbolRe = /[^\$\P{Sc}]/u;
  const hasForeignSymbol = foreignSymbolRe.test(text);

  // Check for "$" anywhere
  const hasDollar = text.includes('$');

  // Check for "USD" as whole word
  const usdWordRe = /(?<!\p{L})USD(?!\p{L})/u;
  const hasUsdWord = usdWordRe.test(text);

  const hasForeign = prefixDollar || hasForeignCode || hasForeignSymbol;
  const hasUsd = hasDollar || hasUsdWord;
  const bareDollarIsUsd = !prefixDollar && !hasDollarCode;
  const unmarkedIsUsd = hasUsd && !hasForeign;

  return { bareDollarIsUsd, unmarkedIsUsd };
}

/**
 * The places in `text` where the amount `cents` stands, in order. For each findNumbers(text) entry
 * with that cents value, take before = markerBefore(text, start) and after = markerAfter(text,
 * end). Then:
 * - foreign: before.currency or after is "foreign" (foreign beats USD);
 * - usd (only when not foreign): true if before.currency or after is "usd"; else if
 *   before.currency is "dollar", currencies.bareDollarIsUsd; else false. An amount with no marker
 *   of its own is never USD, whatever else the text says;
 * - credit: before.credit.
 * A number with no marker at all AND no two decimals is not an occurrence (leave it out). Every
 * other match is one, even if it is neither usd nor foreign.
 */
export function findOccurrences(text: string, cents: number, currencies: TextCurrencies): Occurrence[] {
  const results: Occurrence[] = [];
  const numbers = findNumbers(text);

  for (const num of numbers) {
    if (num.cents !== cents) continue;

    const before = markerBefore(text, num.start);
    const after = markerAfter(text, num.end);

    // Determine foreign
    const foreign = before.currency === 'foreign' || after === 'foreign';

    // Determine usd (only when not foreign)
    let usd = false;
    if (!foreign) {
      if (before.currency === 'usd' || after === 'usd') {
        usd = true;
      } else if (before.currency === 'dollar') {
        usd = currencies.bareDollarIsUsd;
      } else {
        // No marker at all
        if (num.twoDecimals && currencies.unmarkedIsUsd) {
          usd = true;
        }
      }
    }

    // Determine credit
    const credit = before.credit;

    // Skip if no marker at all AND no two decimals
    if (before.currency === null && after === null && !num.twoDecimals) {
      continue;
    }

    results.push({ start: num.start, usd, foreign, credit });
  }

  return results;
}
```

## Context
Everything needed is here. Do NOT read any file. These already exist in the target file:
```ts
export type TextCurrencies = { bareDollarIsUsd: boolean };
export const FOREIGN_DOLLAR_PREFIXES: readonly string[] = [
  "C", "CA", "CAD", "A", "AU", "AUD", "NZ", "NZD", "HK", "HKD", "S", "SG", "SGD", "R", "MX", "MXN", "NT",
];
export const DOLLAR_CODES: readonly string[] = ["CAD", "AUD", "NZD", "HKD", "SGD", "TWD", "MXN"];
```
The rule changed (the doc comments above are already updated): an amount with no currency marker of
its own is never US dollars. `unmarkedIsUsd` no longer exists.

## Tests
`textCurrencies` and `findOccurrences` in packages/shared/src/receipt-check.test.ts.

## Fixes
1. textCurrencies: return only { bareDollarIsUsd }. Delete the code that only served unmarkedIsUsd
   (foreign code and symbol checks, "$" and "USD" checks).
2. findOccurrences: delete the branch that set usd from a two-decimal unmarked number. Keep
   everything else, including which numbers are left out.

## Constraints
No new imports, no new functions. Keep the signatures and doc comments.
