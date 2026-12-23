target: packages/server/src/lookup.ts
markers: failure-cause

## Functions (current code)
```ts
/**
 * A short, safe reason for a failed search, built only from these fixed forms. In order:
 * - an Error whose message matches /^HTTP \d{3}$/ (searchService's own): that message;
 * - an Error (or DOMException) with name "TimeoutError": "timed out";
 * - a TypeError (what fetch throws when it can't connect): "could not connect";
 * - anything else: "unexpected reply".
 */
function failureCause(error: unknown): string {
  throw new Error("not implemented");
}
```

## Task
Implement it.

## Context
searchService in this file throws new Error(`HTTP ${response.status}`).

## Tests
packages/server/src/lookup.test.ts, describe("lookupQuery") and describe("lookupMerchant")

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions and constants inside the body are fine). Keep the signature exactly. Keep the doc comment as it is.
