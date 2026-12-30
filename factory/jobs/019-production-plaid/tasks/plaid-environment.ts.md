target: packages/server/src/plaid-environment.ts
markers: plaid-environment

## Functions
```ts
// FACTORY:BEGIN plaid-environment
/**
 * The settings of one Plaid set, a new object on each call:
 * - "sandbox": baseUrl "https://sandbox.plaid.com", secretName "PLAID_SECRET",
 *   itemsFile "plaid-items.sandbox.json", slotsFile null;
 * - "production": baseUrl "https://production.plaid.com", secretName "PLAID_PRODUCTION_SECRET",
 *   itemsFile "plaid-items.production.json", slotsFile "plaid-slots.production.json".
 */
export function plaidEnvironment(set: PlaidSet): PlaidEnvironment {
  throw new Error("not implemented");
}
// FACTORY:END plaid-environment
```

## Context
Types PlaidSet and PlaidEnvironment are at the top of packages/server/src/plaid-environment.ts.

## Tests
packages/server/src/plaid-environment.test.ts

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

