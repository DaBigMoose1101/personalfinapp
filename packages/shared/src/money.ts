/**
 * Formats whole cents as US dollars: 123456 is "$1,234.56", -5 is "-$0.05", 0 and -0 are
 * "$0.00". The minus sign comes before the "$". Thousands are separated by commas and there are
 * always two digits of cents. Dollars and cents are found with integer arithmetic (% and
 * subtraction), never by dividing into a fraction and rounding.
 * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer.
 */
export function formatCents(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("cents must be a whole number");
  }

  const negative = cents < 0;
  const absCents = Math.abs(cents);

  const remainder = absCents % 100;
  const dollars = (absCents - remainder) / 100;
  const centsStr = remainder.toString().padStart(2, "0");

  const dollarsStr = dollars.toLocaleString("en-US");

  const sign = negative ? "-$" : "$";
  return sign + dollarsStr + "." + centsStr;
}

/** The largest amount a budget or goal can have: $10,000,000.00. */
export const MAX_PLAN_CENTS = 1_000_000_000;

/**
 * Typed dollar text as whole cents, or null. The text is trimmed, then must be, in full: an
 * optional "$", the digits of the dollars (either plain digits, or 1 to 3 digits followed by one
 * or more groups of "," and exactly 3 digits), and optionally "." with 1 or 2 digits.
 * "450" gives 45000, "$1,234.5" gives 123450, "0.01" gives 1. Null for anything else: a sign,
 * "1,23", "1.234", ".5", "5.", "1e3", "", "$", a space inside, and a result below 1 or above
 * MAX_PLAN_CENTS. Only integer arithmetic: never parse a number that has a "." in it, and never
 * multiply a fraction. One decimal digit means tenths ("1.5" is 150). Never throws.
 */
export function parseDollars(text: string): number | null {
  const trimmed = text.trim();

  if (trimmed.length === 0) return null;

  // Strip optional leading "$"
  let s = trimmed;
  if (s.startsWith("$")) {
    s = s.slice(1);
  }

  if (s.length === 0) return null;

  // Count dots — must be 0 or 1
  const dotCount = s.split(".").length - 1;
  if (dotCount > 1) return null;

  let dollarsStr: string;
  let centsStr: string | null = null;

  const dotIndex = s.indexOf(".");
  if (dotIndex === -1) {
    dollarsStr = s;
  } else {
    dollarsStr = s.slice(0, dotIndex);
    centsStr = s.slice(dotIndex + 1);

    // Cents must be exactly 1 or 2 digits
    if (centsStr.length === 0 || centsStr.length > 2) return null;
    for (let i = 0; i < centsStr.length; i++) {
      if (centsStr.charCodeAt(i) < 0x30 || centsStr.charCodeAt(i) > 0x39) return null;
    }
  }

  // Dollars part must not be empty
  if (dollarsStr.length === 0) return null;

  // Validate dollars: plain ASCII digits, or comma-separated groups
  // Plain: [0-9]+
  // Comma: [0-9]{1,3}(,[0-9]{3})+
  const plainOk = /^[0-9]+$/.test(dollarsStr);
  const commaOk = /^[0-9]{1,3}(,[0-9]{3})+$/.test(dollarsStr);
  if (!plainOk && !commaOk) return null;

  // Remove commas and parse as integer
  const cleanDollars = dollarsStr.replace(/,/g, "");
  const dollars = Number(cleanDollars);
  if (!Number.isSafeInteger(dollars) || dollars < 0) return null;

  // Build total cents using only integer arithmetic
  let totalCents: number;
  if (centsStr === null) {
    totalCents = dollars * 100;
  } else if (centsStr.length === 1) {
    totalCents = dollars * 100 + (centsStr.charCodeAt(0) - 0x30) * 10;
  } else {
    totalCents = dollars * 100 + (centsStr.charCodeAt(0) - 0x30) * 10 + (centsStr.charCodeAt(1) - 0x30);
  }

  // Must be at least 1 cent and at most MAX_PLAN_CENTS
  if (totalCents < 1 || totalCents > MAX_PLAN_CENTS) return null;

  return totalCents;
}

// FACTORY:BEGIN parse-dollars-or-zero
/**
 * Like parseDollars, but zero is allowed: 0 when the trimmed text fully matches
 * /^\$?0+(\.0{1,2})?$/ ("0", "$0.00", "000.0"), else parseDollars(text) ("450" gives 45000;
 * "", "-0", "-1", "1.234" give null). Never gives -0. Never throws.
 */
export function parseDollarsOrZero(text: string): number | null {
  const trimmed = text.trim();
  if (/^\$?0+(\.0{1,2})?$/.test(trimmed)) {
    return 0;
  }
  return parseDollars(text);
}
// FACTORY:END parse-dollars-or-zero

// FACTORY:BEGIN parse-percent
/**
 * Typed percent text as a number from 0 to 100, or null. The text is trimmed, then must be, in
 * full: 1 to 3 ASCII digits, optionally "." and 1 to 3 digits, optionally a final "%"; and the
 * value at most 100. "22.99" and "22.99%" give 22.99, "0" gives 0, "100" gives 100. Null for
 * "", "-1", ".5", "5.", "1e1", "5 %", "100.1", "1000". Never throws.
 */
export function parsePercent(text: string): number | null {
  const trimmed = text.trim();
  const match = /^([0-9]{1,3}(\.[0-9]{1,3})?)%?$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return value;
}
// FACTORY:END parse-percent
