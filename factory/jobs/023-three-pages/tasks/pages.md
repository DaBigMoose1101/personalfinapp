target: packages/shared/src/pages.ts
markers: page-at

## Functions
```ts
// FACTORY:BEGIN page-at
/**
 * The id of the page whose `path` in PAGES is exactly `pathname`. Anything else, including a
 * trailing slash, another letter case, a query or hash, a percent-encoded form or the empty
 * string, is "home". Never throws.
 */
export function pageAt(pathname: string): PageId {
  throw new Error("not implemented");
}
// FACTORY:END page-at
```

## Context
PAGES and PageId are declared above the stub in the same file.

## Tests
packages/shared/src/pages.test.ts

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. No zod.
