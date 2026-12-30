target: packages/server/src/overview.ts
markers: data-set-of

## Functions
```ts
// FACTORY:BEGIN data-set-of
/**
 * The data set a directory holds: basename(dir) when it is "sandbox" or "production" (exact
 * match), else "sample".
 */
function dataSetOf(dir: string): Overview["dataSet"] {
  throw new Error("not implemented");
}
// FACTORY:END data-set-of
```

## Context
basename is imported from node:path. Overview['dataSet'] is "sample" | "sandbox" | "production".

The previous version of `data-set-of` (before this change; adapt it to the new doc comment above):
```ts
/**
 * The data set a directory holds: "sandbox" if basename(dir) is "sandbox", else "sample".
 */
function dataSetOf(dir: string): Overview["dataSet"] {
  return basename(dir) === "sandbox" ? "sandbox" : "sample";
}
```

## Tests
packages/server/src/overview.test.ts (names the set of a directory)

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

