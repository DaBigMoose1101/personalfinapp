target: packages/shared/src/categories.ts
markers: normalize-category-name

## Functions
```ts
/**
 * The stored form of a name for a category of the user's own, or null if it can't be one.
 * `raw` is put in NFC form, every run of whitespace becomes one space, and it is trimmed. The
 * result is refused (null) if it: has a control, format, surrogate or line/paragraph separator
 * character (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u); is longer than MAX_CATEGORY_NAME code
 * points; has no letter or digit (/[\p{L}\p{N}]/u); or, ignoring case (toLowerCase), equals
 * "unlabeled", "__proto__", a CATEGORIES entry, or a CATEGORIES entry with "_" replaced by a
 * space ("card payment").
 */
export function normalizeCategoryName(raw: string): string | null {
  throw new Error("not implemented");
}
```

## Context
CATEGORIES, MAX_CATEGORY_NAME are in this file. Count code points with Array.from(s).length.

## Tests
packages/shared/src/categories.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.
Use the u flag on regexes with \p{...}. Check for control/format characters AFTER collapsing whitespace.
