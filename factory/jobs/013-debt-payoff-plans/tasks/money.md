target: packages/shared/src/money.ts
markers: parse-dollars-or-zero, parse-percent

## Functions
```ts
// FACTORY:BEGIN parse-dollars-or-zero
/**
 * Like parseDollars, but zero is allowed: 0 when the trimmed text fully matches
 * /^\$?0+(\.0{1,2})?$/ ("0", "$0.00", "000.0"), else parseDollars(text) ("450" gives 45000;
 * "", "-0", "-1", "1.234" give null). Never gives -0. Never throws.
 */
export function parseDollarsOrZero(text: string): number | null {
  throw new Error("not implemented");
}
// FACTORY:END parse-dollars-or-zero
```
```ts
// FACTORY:BEGIN parse-percent
/**
 * Typed percent text as a number from 0 to 100, or null. The text is trimmed, then must be, in
 * full: 1 to 3 ASCII digits, optionally "." and 1 to 3 digits, optionally a final "%"; and the
 * value at most 100. "22.99" and "22.99%" give 22.99, "0" gives 0, "100" gives 100. Null for
 * "", "-1", ".5", "5.", "1e1", "5 %", "100.1", "1000". Never throws.
 */
export function parsePercent(text: string): number | null {
  throw new Error("not implemented");
}
// FACTORY:END parse-percent
```

## Context
- parseDollars is defined earlier in the same file.

## Tests
packages/shared/src/debt-money.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
