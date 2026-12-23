target: packages/shared/src/money.ts
markers: format-cents

## Functions
```ts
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
```

## Context
No imports in this file; none needed.

## Tests
packages/shared/src/money.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. Use Number.isSafeInteger. For commas use toLocaleString("en-US") or a plain string method on the whole-dollar integer.
