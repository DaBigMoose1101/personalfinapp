target: packages/shared/src/plans.ts
markers: spent-by-category

## Functions

```ts
// FACTORY:BEGIN spent-by-category
/**
 * What was spent per category in one calendar month ("YYYY-MM", the first 7 characters of a
 * transaction's date): the sum of flowOf(account type, amountCents, category).outCents over that
 * month's transactions, by category. The category is data.labels[tx.id].category only if
 * Object.hasOwn(data.labels, tx.id) (so an id such as "constructor" is safe); the account type is
 * that of the account with tx.accountId, undefined if there is none. Skipped: unlabeled
 * transactions, and those whose outCents is 0 (so transfers and money in add no entry). Refunds
 * can make a sum negative. A sum is never -0 (it can be 0 when a refund cancels a purchase).
 * `month` null gives an empty map. Changes none of its input. Never throws.
 */
export function spentByCategory(data: DataSet, month: string | null): Map<string, number> {
  throw new Error("not implemented");
}
// FACTORY:END spent-by-category
```

## Context

- flowOf: packages/shared/src/cash-flow.ts. DataSet ({ accounts, transactions, labels }): packages/shared/src/reports.ts.
- monthlyCashFlow in cash-flow.ts does a similar loop.

## Tests

packages/shared/src/plans.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
