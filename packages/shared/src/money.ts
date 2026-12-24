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

// FACTORY:BEGIN parse-dollars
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
  throw new Error("not implemented");
}
// FACTORY:END parse-dollars
