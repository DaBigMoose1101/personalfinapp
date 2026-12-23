target: packages/shared/src/money.ts
markers: format-cents

## Current code
```ts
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
  const absCents = negative ? -cents : cents;

  const dollars = Math.floor(absCents / 100);
  const remainder = absCents % 100;
  const centsStr = remainder.toString().padStart(2, "0");

  const dollarsStr = dollars.toLocaleString("en-US");

  const sign = negative ? "-$" : "$";
  return sign + dollarsStr + "." + centsStr;
}
```

## Output
```
formats 0 as $0.00 (input -0): expected '$0.00', received '$-0.00'
```
## Diagnosis
For -0, `absCents` stays -0, and toLocaleString gives "-0". Also the doc comment asks for dollars by subtraction, not division and rounding.
## Fix
1. Use `const absCents = Math.abs(cents);`.
2. Compute `dollars` as `(absCents - remainder) / 100`.

## Context
None.

## Tests
packages/shared/src/money.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. No new imports or functions; keep signatures and doc comments. Do not use `any`.
