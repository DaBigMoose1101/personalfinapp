// Saving and removing statement imports. Each runs as one enqueue() task and reads everything
// before the first write.
import type { SaveImportInput } from "@finapp/shared/agent-inputs";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { isImportedAccount } from "@finapp/shared/statement";
import { changedMonths } from "./bank-sync.ts";
import { ChangeError } from "./labeling.ts";
import { readBankSources } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { settle } from "./receipts.ts";
import { ACCOUNTS_FILE, LABELS_FILE, RECEIPTS_FILE, readDataFile, writeDataFile, writeTransactions } from "./storage.ts";

const NOT_IMPORTED = "That account wasn't created by an import.";
const NO_IMPORT = "That import no longer exists.";

/**
 * The transactions grouped by month (date.slice(0, 7)), each month's in the given order.
 */
function monthsOf(transactions: Transaction[]): Map<string, Transaction[]> {
  const result = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const existing = result.get(month);
    if (existing) {
      existing.push(tx);
    } else {
      result.set(month, [tx]);
    }
  }
  return result;
}

/**
 * Saves one import, inside enqueue. Read with readBankSources(dir) (accounts, transactions, and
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
 * RECEIPTS_FILE is read before the first write (a damaged one stops the save), and settle(dir)
 * runs last. removeImport does the same.
 */
export function saveImport(dir: string, input: SaveImportInput): Promise<void> {
  return enqueue(async () => {
    const sources = await readBankSources(dir);
    await readDataFile(dir, RECEIPTS_FILE);
    const { accounts, transactions: stored } = sources;

    const importId = input.importId;
    const account = input.account;

    // Handle account
    let accountId: string;
    let newAccounts: Account[];

    if (account.kind === "existing") {
      const existingAccount = accounts.find(
        (a) => a.id === account.id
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
              account.balanceCents !== null
                ? account.balanceCents
                : a.balanceCents,
          };
        }
        return a;
      });
    } else {
      accountId = `import-account-${importId}`;
      const newAccount: Account = {
        id: accountId,
        name: account.name,
        institution: account.institution,
        type: account.type,
        balanceCents: account.balanceCents,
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
      (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)
    );
    for (const [month, txs] of sortedMonths) {
      await writeTransactions(dir, month, txs);
    }
    await settle(dir);
  });
}

/**
 * Removes one import, inside enqueue. Read with readBankSources(dir). Its transactions are those
 * whose id starts with "import-<importId>-"; none: ChangeError(404, NO_IMPORT). Then, in this order:
 * 1. LABELS_FILE without their ids (write only if a label was removed; keep the others);
 * 2. ACCOUNTS_FILE without each of their accounts that passes isImportedAccount and has no other
 *    transaction left (write only if one is removed);
 * 3. each month of changedMonths(monthsOf(stored), [], their ids), oldest first, with
 *    writeTransactions.
 */
export function removeImport(dir: string, importId: string): Promise<void> {
  return enqueue(async () => {
    const sources = await readBankSources(dir);
    await readDataFile(dir, RECEIPTS_FILE);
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
    const importAccountIds = new Set(importTransactions.map((t) => t.accountId));
    const newAccounts = accounts.filter((a) => {
      if (!isImportedAccount(a.id) || !importAccountIds.has(a.id)) {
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
    await settle(dir);
  });
}
