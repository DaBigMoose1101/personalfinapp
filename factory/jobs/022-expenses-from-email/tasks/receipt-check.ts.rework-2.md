target: packages/shared/src/receipt-check.ts
markers: find-numbers, marker-after

## Functions (current code)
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

  // Collect all matches with their indexes
  const matches = [...text.matchAll(candidateRe)];

  let i = 0;
  while (i < matches.length) {
    const match = matches[i];
    const run = match[0];
    const start = match.index;
    const end = start + run.length;

    // Skip if directly preceded by "." or ","
    if (start > 0 && (text.charAt(start - 1) === '.' || text.charAt(start - 1) === ',')) {
      i += 1;
      continue;
    }

    if (!validRe.test(run)) {
      i += 1;
      continue;
    }

    // Check for space-grouped thousands
    const isSmallRun = /^\d{1,3}$/.test(run);
    if (isSmallRun) {
      const before = markerBefore(text, start);
      if (before.currency !== null) {
        // Look at the next run
        let j = i + 1;
        while (j < matches.length) {
          const nextRun = matches[j][0];
          const nextStart = matches[j].index;

          // Check if the text between is exactly one whitespace character (not \n or \r)
          const gapLen = nextStart - end;
          if (gapLen !== 1) break;
          const gapChar = text.charAt(end);
          if (!/[^\S\r\n]/.test(gapChar)) break;

          // Check if next run matches /^\d{3}(?!\d)/
          if (!/^\d{3}$/.test(nextRun)) break;

          // Skip both runs
          i += 2;

          // Keep skipping while the last skipped run is just 3 digits and followed by such a pattern
          while (i < matches.length) {
            const lastRun = matches[i][0];
            const lastStart = matches[i].index;
            const lastGapLen = lastStart - (matches[i - 1].index + matches[i - 1][0].length);
            if (lastGapLen !== 1) break;
            const lastGapChar = text.charAt(matches[i - 1].index + matches[i - 1][0].length);
            if (!/[^\S\r\n]/.test(lastGapChar)) break;
            if (!/^\d{3}$/.test(lastRun)) break;
            i += 1;
          }
          break;
        }
        continue;
      }
    }

    const hasDot = run.includes('.');
    const clean = run.replace(/[,.]/g, '');
    const numStr = hasDot ? clean : clean + '00';
    const cents = Number(numStr);
    if (!Number.isSafeInteger(cents)) {
      i += 1;
      continue;
    }
    results.push({ cents, start, end, twoDecimals: hasDot });
    i += 1;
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
## Output
The test run never finishes (infinite loop in findNumbers). tsc: TS18048 / TS2532 "possibly undefined" in both functions.

## Diagnosis and fixes
1. findNumbers loops forever: when a small run has a marker but the next run is not grouped, `continue` runs without advancing i. Replace the whole grouped-thousands section with this simple shape, inside `for (let i = 0; i < matches.length; i++)` over `const match = matches[i]!;`:
   - if the run is preceded by "." or ",": continue.
   - if /^\d{1,3}$/.test(run) and markerBefore(text, start).currency !== null: let last = i; while (last + 1 < matches.length) { const a = matches[last]!, b = matches[last + 1]!; const gap = text.slice(a.index + a[0].length, b.index); if (!/^[^\S\r\n]$/.test(gap) || !/^\d{3}(?!\d)/.test(b[0])) break; last++; if (!/^\d{3}$/.test(b[0])) break; } if (last > i) { i = last; continue; }
   - then the validRe check, cents and push as now (use `continue`, no manual i increments).
   Note the next run must only START with exactly 3 digits ("234.56", "234,56"), not be exactly 3 digits.
2. Type errors: noUncheckedIndexedAccess. Use matches[i]!, and slice[x]! or slice.charAt(x) in markerAfter. match.index is a number.

## Tests
packages/shared/src/receipt-check.test.ts: findNumbers, markerAfter, checkReceiptAmount

## Constraints
Do not read any file. No new top-level functions, constants or imports. No `any`. Linear time. Pass the code, with its doc comment, without FACTORY marker lines.
