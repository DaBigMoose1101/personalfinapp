target: packages/server/src/storage.ts
markers: invalid-value-message

## Current code
```ts
/**
 * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
 * issue joined with "." (for example "0.balanceCents"). If that path is empty, returns
 * "<prefix>: invalid value". Uses nothing else from the error (never its message or input).
 */
function invalidValueMessage(prefix: string, error: z.ZodError): string {
  const firstIssue = error.issues[0];
  const path = firstIssue.path.join(".");
  if (path === "") {
    return `${prefix}: invalid value`;
  }
  return `${prefix}: invalid value at ${path}`;
}
```

## Failures
Type check: TS18048: 'firstIssue' is possibly 'undefined'.

## Diagnosis and fixes
1. noUncheckedIndexedAccess is on. Use `error.issues[0]?.path.join(".") ?? ""`.

## Context
Imports are at the top of the file.

## Tests
packages/server/src/storage.test.ts

## Constraints
No new functions or imports. Keep the signature and doc comment.
