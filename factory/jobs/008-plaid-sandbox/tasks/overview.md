target: packages/server/src/overview.ts
markers: data-set-of

## Functions

```ts
// FACTORY:BEGIN data-set-of
/**
 * The data set a directory holds: "sandbox" if basename(dir) is "sandbox", else "sample".
 */
function dataSetOf(dir: string): Overview["dataSet"] {
  throw new Error("not implemented");
}
// FACTORY:END data-set-of
```

## Context

- Overview type: packages/shared/src/overview.ts. `basename` is already imported from node:path.

## Tests

packages/server/src/overview.test.ts

## Constraints

No new imports. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
