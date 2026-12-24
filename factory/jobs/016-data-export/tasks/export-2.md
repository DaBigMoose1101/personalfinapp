target: packages/shared/src/export.ts
markers: transaction-rows, account-rows, debt-rows, cash-flow-rows

## Functions

```ts
// FACTORY:BEGIN transaction-rows
/**
 * One row per transaction of source.data, sorted by date then id, both descending (plain < and >,
 * not localeCompare). Cells: date; account name and institution of the account with id
 * accountId, each through cleanBankText (both null if there is no such account);
 * cleanMerchant(merchant) (may be null); cleanBankText(description); the category of
 * labels[id] if Object.hasOwn(labels, id), else "unlabeled"; amountCents (never -0);
 * "Yes" if pending else "No". No ids. Changes no input (sort a copy).
 */
function transactionRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END transaction-rows

// FACTORY:BEGIN account-rows
/**
 * One row per account of source.data.accounts, in the stored order: cleanBankText(name),
 * cleanBankText(institution), type, balanceCents (never -0), creditLimitCents (null stays
 * null). No ids.
 */
function accountRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END account-rows

// FACTORY:BEGIN debt-rows
/**
 * One row per debt of source.debts, in the given order: cleanBankText(name), owedCents (never
 * -0), aprPercent, minimumCents (null stays null). No ids.
 */
function debtRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END debt-rows

// FACTORY:BEGIN cash-flow-rows
/**
 * One row per entry of monthlyCashFlow(data.accounts, data.transactions, data.labels), in its
 * order: month, inCents, outCents, netCents. No transactions: [].
 */
function cashFlowRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END cash-flow-rows
```

## Context
- Read the top of packages/shared/src/export.ts: types, COLUMNS, tableOf and the imports.
- flowOf and monthlyCashFlow: packages/shared/src/cash-flow.ts. cleanBankText: packages/shared/src/bank-text.ts. cleanMerchant: packages/shared/src/labels.ts.
- DataSet: packages/shared/src/reports.ts:16. Debt: packages/shared/src/debt-payoff.ts:7. Account, Transaction, Goal: packages/shared/src/schemas.ts.
- formatCents in packages/shared/src/money.ts shows the integer arithmetic and the RangeError.

## Tests
packages/shared/src/export.test.ts (one describe per function; the exportTable cases cover all row functions).

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
- Pure: no zod, no Node imports, never change an input, no money value is -0 (use `x || 0` on non-null money).
- Sort with plain < and >, never localeCompare. Look up labels only with Object.hasOwn.

The functions are short: write them directly, without long planning.
