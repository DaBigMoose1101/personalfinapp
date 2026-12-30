target: packages/shared/src/receipt-check.ts
markers: find-numbers, marker-after

## Functions (current code; the doc comments are new and say what is required)
```ts
/**
 * Every number in `text`, in order. A candidate is a maximal run matched by the
 * pattern \d+(?:[.,]\d+)* with the g flag (ASCII digits). It is a number only if the WHOLE run matches
 * ^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$ (plain digits or correct comma groups, then
 * optionally "." and exactly two digits); otherwise the whole run is skipped, so "22,50",
 * "1.234,56", "12.345" and "1.5" give nothing (never a part of them).
 * cents: whole numbers are dollars ("45" is 4500, "1,234.56" is 123456). Use integer arithmetic:
 * remove "," and ".", append "00" when there are no decimals, then Number(). Skip a run whose
 * value is not a safe integer. twoDecimals says whether it had the "." and two digits.
 * A run directly preceded by "." or "," is skipped (".45", "$.45", ",45" give nothing).
 * Space-grouped thousands are never split into parts: when a run that is just 1 to 3 digits has a
 * currency marker before it (markerBefore(text, start).currency is not null), and is followed by
 * exactly one whitespace character that is not "\n" or "\r" (a space, no-break or thin space) and
 * then a run whose leading digits are exactly 3, BOTH are skipped. While the run just skipped that
 * way is just 3 digits and is again followed by such a space and run, skip that one too
 * ("$1 234 567.89" gives nothing; "$1 234.56 789" gives only 789). Without a marker before the
 * first run nothing changes ("2 150.00 USD" gives 2 and 150.00). Linear time: walk the runs once.
 */
export function findNumbers(text: string): FoundNumber[] {
  const results: FoundNumber[] = [];
  const candidateRe = /\d+(?:[.,]\d+)*/g;
  const validRe = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{2})?$/;
  let match: RegExpExecArray | null;
  while ((match = candidateRe.exec(text)) !== null) {
    const run = match[0];
    const start = match.index;
    const end = start + run.length;
    if (!validRe.test(run)) continue;
    const hasDot = run.includes('.');
    const clean = run.replace(/[,.]/g, '');
    const numStr = hasDot ? clean : clean + '00';
    const cents = Number(numStr);
    if (!Number.isSafeInteger(cents)) continue;
    results.push({ cents, start, end, twoDecimals: hasDot });
  }
  return results;
}

/**
 * The currency marker just after the number that ends at `end` (exclusive): "usd", "foreign" or
 * null. The marker may touch the number or be one whitespace character (/\s/) away. It is:
 * - the whole run of ASCII letters "USD": "usd"; one of FOREIGN_CODES: "foreign" (look at no more
 *   than 4 letters; "EUROS" is nothing);
 * - a currency symbol (/\p{Sc}/u) other than "$": "foreign";
 * - letters that are one of FOREIGN_DOLLAR_PREFIXES followed at once by "$" (as in "5.00 C$"):
 *   "foreign".
 * A plain "$" after a number is nothing. But if a digit follows the marker ON THE SAME LINE
 * (touching, or after one whitespace character other than "\n" or "\r" and/or one minus "-" or
 * "\u2212"), the marker belongs to that next number: return null. A line break between the marker
 * and the digit keeps the marker with this number ("22.50 EUR\n1 item" is "foreign"). Cost does not depend on the length of `text` (slice a short piece from
 * `end`, for example 12 characters).
 */
export function markerAfter(text: string, end: number): "usd" | "foreign" | null {
  // Slice a short piece from end (at most 12 chars) for constant-cost lookup
  const slice = text.slice(end, end + 12);

  let j = 0;
  // Skip at most one whitespace character
  if (j < slice.length && /\s/.test(slice.charAt(j))) {
    j += 1;
  }

  if (j >= slice.length) return null;

  const ch = slice.charAt(j);

  // Check for currency symbol other than "$"
  if (ch !== '$' && /\p{Sc}/u.test(ch)) {
    // Check if a digit follows the marker
    let k = j + 1;
    // Skip one whitespace and/or one minus
    if (k < slice.length && /\s/.test(slice.charAt(k))) k += 1;
    if (k < slice.length && (slice.charAt(k) === '-' || slice.charAt(k) === '\u2212')) k += 1;
    if (k < slice.length && /\d/.test(slice.charAt(k))) return null;
    return 'foreign';
  }

  // Check for "$"
  if (ch === '$') {
    // Plain "$" is nothing, but check if a digit follows
    let k = j + 1;
    if (k < slice.length && /\s/.test(slice.charAt(k))) k += 1;
    if (k < slice.length && (slice.charAt(k) === '-' || slice.charAt(k) === '\u2212')) k += 1;
    if (k < slice.length && /\d/.test(slice.charAt(k))) return null;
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
      // Check if a digit follows the marker
      let m = k + 1;
      if (m < slice.length && /\s/.test(slice.charAt(m))) m += 1;
      if (m < slice.length && (slice.charAt(m) === '-' || slice.charAt(m) === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice.charAt(m))) return null;
      return 'foreign';
    }

    // Check for "USD" or FOREIGN_CODES
    if (letters === 'USD') {
      // Check if a digit follows the marker
      let m = k;
      if (m < slice.length && /\s/.test(slice.charAt(m))) m += 1;
      if (m < slice.length && (slice.charAt(m) === '-' || slice.charAt(m) === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice.charAt(m))) return null;
      return 'usd';
    }
    if (FOREIGN_CODES.includes(letters)) {
      // Check if a digit follows the marker
      let m = k;
      if (m < slice.length && /\s/.test(slice.charAt(m))) m += 1;
      if (m < slice.length && (slice.charAt(m) === '-' || slice.charAt(m) === '\u2212')) m += 1;
      if (m < slice.length && /\d/.test(slice.charAt(m))) return null;
      return 'foreign';
    }

    // Letters don't match any known code
    return null;
  }

  return null;
}
```
## Output
New tests fail: findNumbers(".45 USD") gives 4500 (expected nothing); findNumbers("$1 234.56") gives 100 and 23456 (expected nothing); markerAfter for "22.50 EUR\n1 item" gives null (expected "foreign").

## Diagnosis and fixes
1. findNumbers: skip a run when text.charAt(start - 1) is "." or ",".
2. findNumbers: collect the runs (with their indexes) with matchAll, then walk them once with an index. If a run matches /^\d{1,3}$/ and markerBefore(text, start).currency !== null, look at the next run: it is grouped when the text between them is exactly one character matching /[^\S\r\n]/ and the next run matches /^\d{3}(?!\d)/. Then skip both, and keep skipping further runs the same way while the last skipped run matches /^\d{3}$/. Advance the index past every skipped run. markerBefore is in the same file.
3. markerAfter: wherever it checks whether a digit follows the marker, the whitespace skipped before the digit (both before and after the minus position, if any) must match /[^\S\r\n]/ instead of /\s/. The single whitespace between the NUMBER and the marker stays /\s/. A tidy way: const rest = slice after the marker; return null only if /^[^\S\r\n]?[-\u2212]?\d/.test(rest). Behaviour otherwise unchanged.

## Tests
packages/shared/src/receipt-check.test.ts: findNumbers, markerAfter, checkReceiptAmount

## Constraints
Do not read any file. No new top-level functions, constants or imports. No `any`. noUncheckedIndexedAccess is on. Linear time on 512 KiB of hostile text. Pass the code, with its doc comment, without FACTORY marker lines.
