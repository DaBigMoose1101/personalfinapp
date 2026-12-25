target: packages/shared/src/statement.ts
markers: full-dates, guess-statement-end, duplicate-rows, is-imported-account, list-imports

## Functions

```ts
/**
 * Every date with a year in `text`, in order, with its start and end (exclusive) index. Forms:
 * M/D/YYYY, M/D/YY (20YY), YYYY-MM-DD, and "Jan 5, 2026" (month names as in leadingDate; the
 * comma is optional). A form inside a longer run of digits doesn't count. Impossible dates are
 * left out.
 */
function fullDates(text: string): FullDate[] {
  throw new Error("not implemented");
}

/**
 * The statement's last day, or null. First: the second date of the first range found, line by line:
 * two neighbouring fullDates on one line with only "-", "\u2013", "\u2014", "to" or "through"
 * (with any spaces, any case) between them. Else the latest full date anywhere that is no later
 * than `today` (YYYY-MM-DD) plus 60 days (compute in UTC). Else null.
 */
export function guessStatementEnd(lines: string[], today: string): string | null {
  throw new Error("not implemented");
}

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

Types and constants are at the top of packages/shared/src/statement.ts (lines 1-50); read them there.
isoDate and leadingDate (month names) are already in the file. Transaction is in packages/shared/src/schemas.ts (transactionSchema).

## Tests

packages/shared/src/statement.test.ts: describe blocks guessStatementEnd and 'duplicateRows and listImports'.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. Pure code: no Node APIs, no zod. Money is integer cents, never -0 (write `x === 0 ? 0 : -x`). Compare strings with < and >, not localeCompare. In a regex, write the minus sign as \u2212.
