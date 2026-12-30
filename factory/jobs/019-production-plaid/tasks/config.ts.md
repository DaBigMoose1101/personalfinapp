target: packages/server/src/config.ts
markers: parse-data-set

## Functions
```ts
// FACTORY:BEGIN parse-data-set
/**
 * Reads the FINAPP_DATA_SET setting. undefined or "" is "sample"; "sample", "sandbox" and
 * "production" are themselves. Anything else (no trimming, case matters) throws
 * RangeError("FINAPP_DATA_SET must be sample, sandbox or production").
 */
export function parseDataSet(value: string | undefined): "sample" | "sandbox" | "production" {
  throw new Error("not implemented");
}
// FACTORY:END parse-data-set
```

## Context
Nothing else is needed.

The previous version of `parse-data-set` (before this change; adapt it to the new doc comment above):
```ts
/**
 * Reads the FINAPP_DATA_SET setting. undefined or "" is "sample"; "sample" is "sample"; "sandbox"
 * is "sandbox". Anything else (no trimming, case matters) throws
 * RangeError("FINAPP_DATA_SET must be sample or sandbox").
 */
export function parseDataSet(value: string | undefined): "sample" | "sandbox" {
  if (value === undefined || value === "") {
    return "sample";
  }

  if (value === "sample") {
    return "sample";
  }

  if (value === "sandbox") {
    return "sandbox";
  }

  throw new RangeError("FINAPP_DATA_SET must be sample or sandbox");
}
```

## Tests
packages/server/src/config.test.ts

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

