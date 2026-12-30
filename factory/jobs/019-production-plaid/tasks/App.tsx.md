target: packages/web/src/App.tsx
markers: uses-plaid, empty-state-text, data-note

## Functions
```ts
// FACTORY:BEGIN uses-plaid
/** True for the data sets whose banks are connected through Plaid: "sandbox" and "production". */
function usesPlaid(dataSet: Overview["dataSet"]): boolean {
  throw new Error("not implemented");
}
// FACTORY:END uses-plaid

// FACTORY:BEGIN empty-state-text
/**
 * What to do when there are no accounts: for "sample", "Run npm run sample-data in the project
 * folder, then reload this page."; for "sandbox" and "production", "Connect a bank to see its
 * accounts and transactions.".
 */
function emptyStateText(dataSet: Overview["dataSet"]): string {
  throw new Error("not implemented");
}
// FACTORY:END empty-state-text

// FACTORY:BEGIN data-note
/**
 * The note above the data.
 * - overview.dataSet "production": "Showing your real accounts and transactions.", with or without
 *   imports.
 * - else, when no account passes isImportedAccount: "Showing sample data. These accounts and
 *   transactions are made up." or, for "sandbox", "Showing Plaid sandbox data. These banks and
 *   transactions are made up.".
 * - with an imported account: "Showing sample data. The accounts and transactions are made up,
 *   except those you imported. Running npm run sample-data deletes your imports." or, in sandbox,
 *   "Showing Plaid sandbox data. These banks and transactions are made up, except those you
 *   imported.".
 * Each is one line, with single spaces.
 */
function dataNote(overview: Overview): string {
  throw new Error("not implemented");
}
// FACTORY:END data-note
```

## Context
Your context is small: read only what you need, not whole large files.
Overview is from @finapp/shared/overview (dataSet: "sample" | "sandbox" | "production"). isImportedAccount is imported.

The previous version of `data-note` (before this change; adapt it to the new doc comment above):
```ts
/**
 * The note saying what is made up. No account passes isImportedAccount:
 * "Showing sample data. These accounts and transactions are made up." or, when overview.dataSet is
 * "sandbox", "Showing Plaid sandbox data. These banks and transactions are made up.".
 * With an imported account: "Showing sample data. The accounts and transactions are made up, except
 * those you imported. Running npm run sample-data deletes your imports." or, in sandbox,
 * "Showing Plaid sandbox data. These banks and transactions are made up, except those you
 * imported.". Each is one line, with single spaces.
 */
function dataNote(overview: Overview): string {
  const hasImported = overview.accounts.some((a) => isImportedAccount(a.id));
  const isSandbox = overview.dataSet === "sandbox";

  if (hasImported) {
    if (isSandbox) {
      return "Showing Plaid sandbox data. These banks and transactions are made up, except those you imported.";
    }
    return "Showing sample data. The accounts and transactions are made up, except those you imported. Running npm run sample-data deletes your imports.";
  }

  if (isSandbox) {
    return "Showing Plaid sandbox data. These banks and transactions are made up.";
  }
  return "Showing sample data. These accounts and transactions are made up.";
}
```

## Tests
packages/web/src/banks.test.tsx (describe the production dashboard, the sandbox dashboard), App.test.tsx, import.test.tsx

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

