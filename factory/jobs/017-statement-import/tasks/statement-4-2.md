target: packages/shared/src/statement.ts
markers: duplicate-rows, is-imported-account, list-imports

## Functions

```ts
/**
 * One boolean per row: true if an existing transaction has the same date and amountCents. Each
 * existing transaction covers at most one row, earlier rows first.
 */
export function duplicateRows(rows: ImportRow[], existing: Transaction[]): boolean[] {
  throw new Error("not implemented");
}

/**
 * True if the account id starts with "import-account-".
 */
export function isImportedAccount(accountId: string): boolean {
  throw new Error("not implemented");
}

/**
 * The imports in the transactions, grouped from ids of the form "import-<uuid>-<n>" (uuid: 8-4-4-4-12
 * hex digits; n: digits). Other ids are ignored. Per import: importId (the uuid), accountId (of its
 * first transaction), count, from and to (earliest and latest date). Sorted by `to`, newest first,
 * then importId ascending, with plain < and >.
 */
export function listImports(transactions: Transaction[]): ImportSummary[] {
  throw new Error("not implemented");
}
```

## Context

In the same file:
```ts
export type ImportRow = { date: string; description: string; amountCents: number };
export type ImportSummary = { importId: string; accountId: string; count: number; from: string; to: string };
// Transaction has id, accountId, date (YYYY-MM-DD), amountCents
```

## Tests

packages/shared/src/statement.test.ts: describe block 'duplicateRows and listImports'.

## Constraints

Use only what the target file already imports and declares, plus the functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`). Inputs never changed.
Everything you need is in this brief: DO NOT read or search any file. Think briefly and call write_function at once.
