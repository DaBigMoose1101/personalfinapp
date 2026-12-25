target: packages/server/src/imports.ts
markers: save-import, remove-import

## Current code

```ts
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
  return (async () => {
    const sources = await readLabelSources(dir);
    const { accounts, transactions: stored } = sources;

    const importId = input.importId;

    // Handle account
    let accountId: string;
    let newAccounts: Account[];

    if (input.account.kind === "existing") {
      const existingAccount = accounts.find(
        (a) => a.id === input.account.id
      );
      if (!existingAccount || !isImportedAccount(existingAccount.id)) {
        throw new ChangeError(404, NOT_IMPORTED);
      }
      accountId = existingAccount.id;
      newAccounts = accounts.map((a) => {
        if (a.id === existingAccount.id) {
          return {
            ...a,
            balanceCents:
              input.account.balanceCents !== null
                ? input.account.balanceCents
                : a.balanceCents,
          };
        }
        return a;
      });
    } else {
      accountId = `import-account-${importId}`;
      const newAccount: Account = {
        id: accountId,
        name: input.account.name,
        institution: input.account.institution,
        type: input.account.type,
        balanceCents: input.account.balanceCents,
        creditLimitCents: null,
      };
      const existingIndex = accounts.findIndex((a) => a.id === accountId);
      if (existingIndex >= 0) {
        newAccounts = [...accounts];
        newAccounts[existingIndex] = newAccount;
      } else {
        newAccounts = [...accounts, newAccount];
      }
    }

    // Create transactions from rows
    const newTransactions: Transaction[] = input.rows.map((row, i) => ({
      id: `import-${importId}-${i}`,
      accountId,
      date: row.date,
      amountCents: row.amountCents,
      description: row.description,
      merchant: row.description === "" ? null : row.description,
      pending: false,
      pendingTransactionId: null,
    }));

    // Compute old import transaction ids to remove
    const oldImportIds = stored
      .filter((t) => t.id.startsWith(`import-${importId}-`))
      .map((t) => t.id);

    // Compute changed months
    const storedMonths = monthsOf(stored);
    const changed = changedMonths(storedMonths, newTransactions, oldImportIds);

    // Write accounts
    await writeDataFile(dir, ACCOUNTS_FILE, newAccounts);

    // Write transactions for each changed month (oldest first)
    const sortedMonths = Array.from(changed.entries()).sort(
      (a, b) => a[0].localeCompare(b[0])
    );
    for (const [month, txs] of sortedMonths) {
      await writeTransactions(dir, month, txs);
    }
  })();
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
  return (async () => {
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
    const newLabels: Record<string, Label> = Object.fromEntries(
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
      (a, b) => a[0].localeCompare(b[0])
    );
    for (const [month, txs] of sortedMonths) {
      await writeTransactions(dir, month, txs);
    }
  })();
}
```

## Diagnosis and fixes

Test output: "creates the account and the transactions: expected 1 to be 2" (the revision did not go up).
1. Both functions must run inside enqueue: `return enqueue(async () => { ... });` not an immediately called async function.
2. tsc: `input.account.id` inside a callback loses narrowing: read `const account = input.account;` first and use `account` (narrowed) or a `const id = account.id` before the callback.
3. tsc: "Cannot find name 'Label'": don't name the type; write `const newLabels = Object.fromEntries(Object.entries(labels).filter(...))`.
4. Sort months with plain < and >, not localeCompare.

## Context

enqueue, monthsOf, changedMonths, readLabelSources, writeDataFile, writeTransactions are imported or in the file.

## Tests

packages/server/src/imports.test.ts

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
