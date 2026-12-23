target: packages/web/src/search.ts
markers: search-transactions

## Functions
```ts
/**
 * The transactions matching `query`, in their given order. The query is split on whitespace
 * into words. A transaction matches if every word appears, ignoring letter case, in at least
 * one of these fields (different words may match different fields; one word never spans two):
 * - merchant (may be null)
 * - description
 * - the name of the account whose id is accountId (there may be none)
 * - categoryLabel(category)
 * - date as YYYY-MM-DD
 * - formatDay(date)
 * - formatCents(amountCents), such as "-$1,650.00"
 * - that amount without "$" and commas, such as "-1650.00"
 * Words are plain text, never patterns (use String includes, no RegExp built from the query).
 * A blank query matches everything. Changes none of its inputs.
 */
export function searchTransactions(
  transactions: OverviewTransaction[],
  accounts: Account[],
  query: string,
): OverviewTransaction[] {
  throw new Error("not implemented");
}
```

## Context
Already imported: formatCents ("-$1,650.00"), categoryLabel(category | null) ("Card payment", "Unlabeled"), formatDay(date) ("Jan 1, 2026"). OverviewTransaction is Transaction & {category} (packages/shared/src/schemas.ts for the fields).

## Tests
packages/web/src/search.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. No regular expression may be built from the query (a fixed /\s+/ split is fine).
