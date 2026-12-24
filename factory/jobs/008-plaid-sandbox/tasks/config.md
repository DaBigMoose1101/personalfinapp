target: packages/server/src/config.ts
markers: parse-data-set

## Functions

```ts
// FACTORY:BEGIN parse-data-set
/**
 * Reads the FINAPP_DATA_SET setting. undefined or "" is "sample"; "sample" is "sample"; "sandbox"
 * is "sandbox". Anything else (no trimming, case matters) throws
 * RangeError("FINAPP_DATA_SET must be sample or sandbox").
 */
export function parseDataSet(value: string | undefined): "sample" | "sandbox" {
  throw new Error("not implemented");
}
// FACTORY:END parse-data-set
```

## Context

- Same style as parsePort in the same file.

## Tests

packages/server/src/config.test.ts (describe parseDataSet)

## Constraints

No imports. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
