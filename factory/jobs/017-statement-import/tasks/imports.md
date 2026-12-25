target: packages/server/src/imports.ts
markers: months-of, save-import, remove-import

## Functions

```ts
/**
 * The transactions grouped by month (date.slice(0, 7)), each month's in the given order.
 */
function monthsOf(transactions: Transaction[]): Map<string, Transaction[]> {
  throw new Error("not implemented");
}

/**
 * Saves one import, inside enqueue. Read with readLabelSources(dir) (accounts, transactions, and
 * also labels and rules so a damaged one stops the save before anything is written).
 * The account:
 * - kind "existing": the stored account with that id, which must also pass isImportedAccount; else
 *   ChangeError(404, NOT_IMPORTED). A non-null balanceCents replaces its balance; null keeps it.
 * - kind "new": { id: "import-account-<importId>", name, institution, type, balanceCents,
 *   creditLimitCents: null }, replacing a stored one with that id in place, else appended.
 * Row i becomes { id: "import-<importId>-<i>", accountId, date, amountCents, description,
 * merchant: description, or null if empty, pending: false, pendingTransactionId: null }.
 * Then write the accounts (writeDataFile ACCOUNTS_FILE), then each month of
 * changedMonths(monthsOf(stored), new transactions, ids of stored transactions that start with
 * "import-<importId>-"), oldest first, with writeTransactions. So saving again never doubles.
 */
export function saveImport(dir: string, input: SaveImportInput): Promise<void> {
  throw new Error("not implemented");
}

/**
 * Removes one import, inside enqueue. Read with readLabelSources(dir). Its transactions are those
 * whose id starts with "import-<importId>-"; none: ChangeError(404, NO_IMPORT). Then, in this order:
 * 1. LABELS_FILE without their ids (write only if a label was removed; keep the others);
 * 2. ACCOUNTS_FILE without each of their accounts that passes isImportedAccount and has no other
 *    transaction left (write only if one is removed);
 * 3. each month of changedMonths(monthsOf(stored), [], their ids), oldest first, with
 *    writeTransactions.
 */
export function removeImport(dir: string, importId: string): Promise<void> {
  throw new Error("not implemented");
}
```

## Context

- enqueue(task): packages/server/src/queue.ts.
- readLabelSources(dir) -> { accounts, labels, rules, transactions }: packages/server/src/overview.ts.
- changedMonths(months, upserts, removedIds): packages/server/src/bank-sync.ts line 250.
- writeDataFile(dir, FILE, value), writeTransactions(dir, month, transactions): packages/server/src/storage.ts.
- SaveImportInput: saveImportInput at the end of packages/shared/src/agent-inputs.ts.
- Account and Transaction: packages/shared/src/schemas.ts.
- ChangeError(status, message): packages/server/src/labeling.ts.

## Tests

packages/server/src/imports.test.ts

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
