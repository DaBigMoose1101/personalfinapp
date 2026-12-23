// FACTORY:BEGIN format-cents
/**
 * Formats whole cents as US dollars: 123456 is "$1,234.56", -5 is "-$0.05", 0 and -0 are
 * "$0.00". The minus sign comes before the "$". Thousands are separated by commas and there are
 * always two digits of cents. Dollars and cents are found with integer arithmetic (% and
 * subtraction), never by dividing into a fraction and rounding.
 * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer.
 */
export function formatCents(cents: number): string {
  throw new Error("not implemented");
}
// FACTORY:END format-cents
