target: packages/shared/src/bank-text.ts
markers: clean-bank-text

## Functions
```ts
/**
 * Cleans one piece of text that came from a bank or merchant. Steps, in this order:
 * 1. Replace each control, format, surrogate, line separator or paragraph separator character
 *    (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu) with a space.
 * 2. Collapse each run of whitespace to one space, and trim.
 * 3. Replace each match of /\d(?:[ -]?\d){7,}/g (8 or more digits, which may be split by single
 *    spaces or hyphens) with "[number]".
 * 4. If the result is longer than 120 code points, keep the first 117 code points and add "...".
 *    Count and cut by code point (Array.from), never splitting a surrogate pair.
 * Never throws.
 */
export function cleanBankText(text: string): string {
  throw new Error("not implemented");
}
```

## Context
No imports needed.

## Tests
packages/shared/src/bank-text.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.
Use the two regular expressions exactly as written in the doc comment. Replace each matched character with one space (step 1 is per character, not per run).
