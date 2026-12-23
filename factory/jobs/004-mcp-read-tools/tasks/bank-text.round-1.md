target: packages/shared/src/bank-text.ts
markers: clean-bank-text

## Current code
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
 * There is no fallback: if a step fails (only for input far beyond any bank text), the error
 * is thrown. Never catch it and return the input, which would be unmasked.
 */
export function cleanBankText(text: string): string {
  try {
    // Step 1: Replace control, format, surrogate, line/paragraph separator chars with a space.
    let result = text.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, " ");

    // Step 2: Collapse each run of whitespace to one space, and trim.
    result = result.replace(/\s+/g, " ").trim();

    // Step 3: Replace 8+ digit sequences (digits may be split by single spaces or hyphens).
    result = result.replace(/\d(?:[ -]?\d){7,}/g, "[number]");

    // Step 4: Truncate to 120 code points if longer, adding "...".
    if (Array.from(result).length > 120) {
      result = Array.from(result).slice(0, 117).join("") + "...";
    }

    return result;
  } catch {
    return text;
  }
}
```

## Output
```
never hands back uncleaned text, even for input too large to process: failed (the digits came back unmasked)
```

## Diagnosis and fixes
1. Remove the try/catch entirely. The catch returns the raw, unmasked input. A failure must propagate as an error.

## Context
No imports.

## Tests
packages/shared/src/bank-text.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes; keep each signature. Copy each doc comment exactly as shown (it has been updated).
