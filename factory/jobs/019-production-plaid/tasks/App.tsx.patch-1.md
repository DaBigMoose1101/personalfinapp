target: packages/web/src/App.tsx
markers: empty-state-text

Your context is small. Do not read large files in full; everything needed is below.

## Functions (current code)
```ts
// FACTORY:BEGIN empty-state-text
/**
 * What to do when there are no accounts: for "sample", "Run npm run sample-data in the project
 * folder, then reload this page."; for "sandbox" and "production", "Connect a bank to see its
 * accounts and transactions.".
 */
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sample") {
    return "Run npm run sample-data in the project folder, then reload this page.";
  }
  return "Connect a bank to see its accounts and transactions.";
}
// FACTORY:END empty-state-text
```

## Test output
App.test.tsx "says there are no accounts yet": expected "Run npm run sample-data in the project folder, then reload this page." for an overview with no dataSet field.

## Diagnosis
Only "sandbox" and "production" should get the Connect text; every other value (including a missing one) gets the sample text, as before.

## Fixes
1. Return "Connect a bank to see its accounts and transactions." only when dataSet is "sandbox" or "production"; otherwise return the sample-data text.

## Tests
packages/web/src/App.test.tsx (App states)

## Constraints
- No new functions or imports. Keep signatures.
