// FACTORY:BEGIN format-cents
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
// FACTORY:END format-cents
