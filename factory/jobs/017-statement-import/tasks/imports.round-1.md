target: packages/server/src/imports.ts
markers: remove-import

## Current code

```ts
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
  return enqueue(async () => {
    const sources = await readLabelSources(dir);
    const { accounts, labels, transactions: stored } = sources;

    // Find import transactions
    const importTransactions = stored.filter((t) =>
      t.id.startsWith(`import-${importId}-`)
    );
    if (importTransactions.length === 0) {
      throw new ChangeError(404, NO_IMPORT);
    }
    const importIds = new Set(importTransactions.map((t) => t.id));

    // Remove labels for import transactions
    const newLabels = Object.fromEntries(
      Object.entries(labels).filter(([key]) => !importIds.has(key))
    );
    const labelsChanged =
      Object.keys(newLabels).length !== Object.keys(labels).length;

    // Remove accounts that are imported and have no other transaction left
    const remainingTxIds = new Set(
      stored.filter((t) => !importIds.has(t.id)).map((t) => t.id)
    );
    const newAccounts = accounts.filter((a) => {
      if (!isImportedAccount(a.id)) {
        return true;
      }
      // Check if this account has any remaining transactions
      const hasRemainingTx = stored.some(
        (t) => t.accountId === a.id && !importIds.has(t.id)
      );
      return hasRemainingTx;
    });
    const accountsChanged = newAccounts.length !== accounts.length;

    // Write labels if changed
    if (labelsChanged) {
      await writeDataFile(dir, LABELS_FILE, newLabels);
    }

    // Write accounts if changed
    if (accountsChanged) {
      await writeDataFile(dir, ACCOUNTS_FILE, newAccounts);
    }

    // Write changed months
    const storedMonths = monthsOf(stored);
    const changed = changedMonths(storedMonths, [], importTransactions.map((t) => t.id));

    // Write transactions for each changed month (oldest first)
    const sortedMonths = Array.from(changed.entries()).sort(
      (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
    );
    for (const [month, txs] of sortedMonths) {
      await writeTransactions(dir, month, txs);
    }
  });
}
```

## Diagnosis and fixes

newAccounts drops every imported account with no transactions, even ones this import never touched. Drop an account only if its id is one of the accountIds of importTransactions, it passes isImportedAccount and no other transaction uses it. Delete the unused `remainingTxIds`.

## Context

No other change.

## Tests

packages/server/src/imports.test.ts: removeImport.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
