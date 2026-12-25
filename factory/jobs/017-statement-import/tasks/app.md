target: packages/web/src/App.tsx
markers: data-note

## Functions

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
  throw new Error("not implemented");
}
```

## Context

isImportedAccount is already imported; Overview is in packages/shared/src/overview.ts.

## Tests

packages/web/src/import.test.tsx: describe block 'the note on top'.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
