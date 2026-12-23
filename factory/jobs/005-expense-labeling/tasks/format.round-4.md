target: packages/web/src/format.ts
markers: category-label

## Functions
```ts
/**
 * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
 * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
 * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
 */
export function categoryLabel(category: Category | null): string {
  throw new Error("not implemented");
}
```

## Context
CATEGORIES: packages/shared/src/categories.ts (use (CATEGORIES as readonly string[]).includes(category)).
Previous body of export function categoryLabel (change only what the doc comment now adds):
```ts
export function categoryLabel(category: Category | null): string {
  if (category === null) return "Unlabeled";
  return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
}

```


## Tests
packages/web/src/format.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

