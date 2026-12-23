target: packages/server/src/config.ts
markers: resolve-data-dir

## Functions
```ts
/**
 * Reads the FINAPP_DATA_DIR setting.
 * `undefined` or "" returns <home>/.local/share/personalfinapp. An absolute path is returned
 * normalized with path.resolve. Anything else (relative paths, including "~/x" and " /x") throws
 * RangeError("FINAPP_DATA_DIR must be an absolute path"). The value is not trimmed and "~" is
 * never expanded.
 */
export function resolveDataDir(value: string | undefined, home: string): string {
  throw new Error("not implemented");
}
```

## Context
`isAbsolute`, `join`, `resolve` are imported from node:path.

## Tests
packages/server/src/data-dir.test.ts

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
