target: packages/server/src/storage.ts
markers: invalid-value-message

## Functions
Current code, with an updated doc comment that the body does not yet follow:
```ts
/**
 * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
 * issue joined with "." (for example "0.balanceCents"). If the first segment of the path is
 * a string, it is a record key (a merchant name or transaction id, so file contents) and is
 * replaced by "*" ("*.category"); array files start with a number. If the path is empty,
 * returns "<prefix>: invalid value". Uses nothing else from the error (never its message
 * or input).
 */
function invalidValueMessage(prefix: string, error: z.ZodError): string {
  const path = error.issues[0]?.path.join(".") ?? "";
  if (path === "") {
    return `${prefix}: invalid value`;
  }
  return `${prefix}: invalid value at ${path}`;
}
```

## Failures
```
never puts a record key in the message: expected 'rules.json is damaged: invalid value at SECRETMARKER' to be 'rules.json is damaged: invalid value at *'
```

## Diagnosis and fixes
1. Copy `error.issues[0]?.path ?? []` (do not mutate the error's array).
2. If the first segment has `typeof === "string"`, replace that one segment with "*". Keep the later segments.
3. Join with "."; an empty result gives "<prefix>: invalid value".

## Context
zod 4 `ZodError`; path segments are strings, numbers or symbols. Imports are at the top of the file.

## Tests
packages/server/src/storage.test.ts, "never puts a record key in the message" and "reports a schema failure".

## Constraints
No new functions or imports. Keep the signature and doc comment. noUncheckedIndexedAccess is on.
