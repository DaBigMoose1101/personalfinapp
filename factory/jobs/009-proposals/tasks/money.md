target: packages/shared/src/money.ts
markers: parse-dollars

## Functions

```ts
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
```

## Context

MAX_PLAN_CENTS is declared just above the function in the same file.

## Tests

packages/shared/src/money.test.ts (describe "parseDollars").

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
