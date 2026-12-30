// Checks a receipt's amount against the cleaned email text. Pure, no zod, linear time: never use a
// pattern that can backtrack quadratically, and never rescan the whole text once per match.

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

export type AmountCheck = "ok" | "missing" | "not-usd" | "refund";
/** A number found in text. `start` and `end` are string indexes, `end` exclusive. */
export type FoundNumber = { cents: number; start: number; end: number; twoDecimals: boolean };
/** A currency marker next to a number. "dollar" is a bare "$". */
export type Currency = "usd" | "dollar" | "foreign";
/** What the whole email says about currencies. */
export type TextCurrencies = { bareDollarIsUsd: boolean };
/** One place in a text where the amount stands. */
export type Occurrence = { start: number; usd: boolean; foreign: boolean; credit: boolean };

// FACTORY:BEGIN find-numbers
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

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const run = match[0];
    const start = match.index;
    const end = start + run.length;

    // Skip if directly preceded by "." or ","
    if (start > 0 && (text.charAt(start - 1) === '.' || text.charAt(start - 1) === ',')) {
      continue;
    }

    if (!validRe.test(run)) {
      continue;
    }

    // Check for space-grouped thousands
    if (/^\d{1,3}$/.test(run) && markerBefore(text, start).currency !== null) {
      let last = i;
      while (last + 1 < matches.length) {
        const a = matches[last]!;
        const b = matches[last + 1]!;
        const gap = text.slice(a.index + a[0].length, b.index);
        if (!/^[^\S\r\n]$/.test(gap) || !/^\d{3}(?!\d)/.test(b[0])) break;
        last++;
        if (!/^\d{3}$/.test(b[0])) break;
      }
      if (last > i) {
        i = last;
        continue;
      }
    }

    const hasDot = run.includes('.');
    const clean = run.replace(/[,.]/g, '');
    const numStr = hasDot ? clean : clean + '00';
    const cents = Number(numStr);
    if (!Number.isSafeInteger(cents)) {
      continue;
    }
    results.push({ cents, start, end, twoDecimals: hasDot });
  }

  return results;
}
// FACTORY:END find-numbers

// FACTORY:BEGIN marker-before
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

  // Step 5: spaced prefix (only when prefix run touching "$" is empty, i.e. currency is "dollar")
  if (currency === 'dollar' && !lineBreakSkipped && i > 1 && text.charAt(i - 1) === '$') {
    // Check if one whitespace (not \n or \r) is just before the "$"
    if (text.charAt(i - 2) !== '\n' && text.charAt(i - 2) !== '\r' && /\s/.test(text.charAt(i - 2))) {
      // Look back at most 4 letters from before the space
      let k = i - 3;
      let word = '';
      while (k >= 0 && /[A-Za-z]/.test(text.charAt(k))) {
        word = text.charAt(k) + word;
        k -= 1;
      }
      if (SPACED_DOLLAR_PREFIXES.includes(word)) {
        currency = 'foreign';
        markerStart = k + 1;
      }
    }
  }

  // Step 6: if line break was skipped and currency is "usd" or "dollar", set to null
  if (lineBreakSkipped && (currency === 'usd' || currency === 'dollar')) {
    currency = null;
  }

  return { currency, credit };
}
// FACTORY:END marker-before

// FACTORY:BEGIN marker-after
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

  // For symbol, "$", and code checks: skip any whitespace (including \n) from the start
  let k = 0;
  if (k < slice.length && /\s/.test(slice.charAt(k))) {
    k += 1;
  }
  const ch = slice.charAt(k);

  // Helper to check if a digit follows the marker on the same line
  const hasDigitAfter = (pos: number): boolean => {
    let m = pos;
    // Skip one whitespace character other than \n or \r
    if (m < slice.length && /[^\S\r\n]/.test(slice.charAt(m))) m += 1;
    // Skip one minus
    if (m < slice.length && (slice.charAt(m) === '-' || slice.charAt(m) === '\u2212')) m += 1;
    // Check for digit
    if (m < slice.length && /\d/.test(slice.charAt(m))) return true;
    return false;
  };

  // Check for currency symbol other than "$"
  if (ch !== '$' && /\p{Sc}/u.test(ch)) {
    if (hasDigitAfter(k + 1)) return null;
    return 'foreign';
  }

  // Check for "$"
  if (ch === '$') {
    if (hasDigitAfter(k + 1)) return null;
    return null;
  }

  // Check for letters (USD or FOREIGN_CODES or FOREIGN_DOLLAR_PREFIXES + "$")
  if (/[A-Za-z]/.test(ch)) {
    // Look at no more than 4 letters
    let m = k;
    while (m < slice.length && m < k + 4 && /[A-Za-z]/.test(slice.charAt(m))) {
      m += 1;
    }
    const letters = slice.slice(k, m);

    // Check for FOREIGN_DOLLAR_PREFIXES followed by "$"
    if (FOREIGN_DOLLAR_PREFIXES.includes(letters) && m < slice.length && slice.charAt(m) === '$') {
      if (hasDigitAfter(m + 1)) return null;
      return 'foreign';
    }

    // Check for "USD" or FOREIGN_CODES
    if (letters === 'USD') {
      // Check if the whitespace before USD is a line break
      if (k > 0 && (slice.charAt(k - 1) === '\n' || slice.charAt(k - 1) === '\r')) {
        return null;
      }
      if (hasDigitAfter(m)) return null;
      return 'usd';
    }
    if (FOREIGN_CODES.includes(letters)) {
      if (hasDigitAfter(m)) return null;
      return 'foreign';
    }

    // Letters don't match any known code
    return null;
  }

  return null;
}
// FACTORY:END marker-after

// FACTORY:BEGIN text-currencies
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

  const bareDollarIsUsd = !prefixDollar && !hasDollarCode;

  return { bareDollarIsUsd };
}
// FACTORY:END text-currencies

// FACTORY:BEGIN find-occurrences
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
        // No marker at all - an amount with no marker of its own is never USD
        usd = false;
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
// FACTORY:END find-occurrences

// FACTORY:BEGIN mentions-refund
/**
 * True if `text` has a refund word, in any letter case, as a whole word (no letter or digit
 * touching it): "refund", "refunds", "refunded", "refunding", "reversal", "chargeback",
 * "money back" or "credited". First blank out these phrases, which don't count: "refund policy",
 * "refund policies", "returns and refunds", "returns & refunds" (words may be separated by any
 * whitespace, also in "money back"). "refundable" and "non-refundable" are not refund words.
 * Linear time.
 */
export function mentionsRefund(text: string): boolean {
  // First, blank out exclusion phrases (words may be separated by any whitespace)
  let cleaned = text
    .replace(/returns\s+&\s+refunds/ig, ' ')
    .replace(/returns\s+and\s+refunds/ig, ' ')
    .replace(/refund\s+policies/ig, ' ')
    .replace(/refund\s+policy/ig, ' ');

  // Search for refund words as whole words (no letter or digit touching)
  // Words: refund(s|ed|ing)?, reversal, chargeback, money back, credited
  // "money back" has any whitespace between words
  const refundWordRe = /(?<![A-Za-z0-9])(?:refund(?:s|ed|ing)?|reversal|chargeback|money\s+back|credited)(?![A-Za-z0-9])/i;

  return refundWordRe.test(cleaned);
}
// FACTORY:END mentions-refund

// FACTORY:BEGIN refund-mask
/**
 * A Uint8Array of body.length: 1 at every index of a line that has a refund word
 * (mentionsRefund(line)), or whose nearest non-blank line above has one; else 0. Lines are split at
 * "\n"; a blank line is empty after trim(). Call mentionsRefund once per line, never once per
 * position, so it is linear time.
 */
export function refundMask(body: string): Uint8Array {
  const mask = new Uint8Array(body.length);
  const lines = body.split('\n');
  let prevNonBlankHasRefund = false;
  let pos = 0;

  for (const line of lines) {
    const lineStart = pos;
    const lineEnd = pos + line.length;
    pos = lineEnd + 1; // +1 for the '\n' separator

    const isBlank = line.trim().length === 0;

    if (isBlank) {
      // Blank line: doesn't reset prevNonBlankHasRefund, marks nothing
    } else {
      const hasRefund = mentionsRefund(line);
      const lineHasRefund = hasRefund || prevNonBlankHasRefund;

      if (lineHasRefund) {
        for (let j = lineStart; j < lineEnd; j++) {
          mask[j] = 1;
        }
      }

      prevNonBlankHasRefund = hasRefund;
    }
  }

  return mask;
}
// FACTORY:END refund-mask

// FACTORY:BEGIN check-receipt-amount
/**
 * Whether an email, as cleaned text, supports a charge of `cents` US dollars.
 * currencies = textCurrencies(subject + "\n" + body). The occurrences are findOccurrences of the
 * subject and of the body, each searched separately with those currencies. The first that applies:
 * 1. no occurrence: "missing";
 * 2. any occurrence is foreign, or none is usd: "not-usd";
 * 3. mentionsRefund(subject), or every occurrence is a credit, or any occurrence IN THE BODY
 *    starts where refundMask(body) is 1: "refund";
 * 4. else "ok".
 * Never throws; linear time.
 */
export function checkReceiptAmount(subject: string, body: string, cents: number): AmountCheck {
  const currencies = textCurrencies(subject + '\n' + body);

  const subjectOccurrences = findOccurrences(subject, cents, currencies);
  const bodyOccurrences = findOccurrences(body, cents, currencies);
  const allOccurrences = [...subjectOccurrences, ...bodyOccurrences];

  // 1. no occurrence: "missing"
  if (allOccurrences.length === 0) {
    return 'missing';
  }

  // 2. any occurrence is foreign, or none is usd: "not-usd"
  const anyForeign = allOccurrences.some((o) => o.foreign);
  const anyUsd = allOccurrences.some((o) => o.usd);
  if (anyForeign || !anyUsd) {
    return 'not-usd';
  }

  // 3. mentionsRefund(subject), or every occurrence is a credit, or any occurrence IN THE BODY
  //    starts where refundMask(body) is 1: "refund"
  if (mentionsRefund(subject)) {
    return 'refund';
  }

  const everyCredit = allOccurrences.every((o) => o.credit);
  if (everyCredit) {
    return 'refund';
  }

  const mask = refundMask(body);
  const anyBodyInMask = bodyOccurrences.some((o) => mask[o.start] === 1);
  if (anyBodyInMask) {
    return 'refund';
  }

  // 4. else "ok"
  return 'ok';
}
// FACTORY:END check-receipt-amount
