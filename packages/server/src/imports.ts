// Saving and removing statement imports. Each runs as one enqueue() task and reads everything
// before the first write.
import type { SaveImportInput } from "@finapp/shared/agent-inputs";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { isImportedAccount } from "@finapp/shared/statement";
import { changedMonths } from "./bank-sync.ts";
import { ChangeError } from "./labeling.ts";
import { readLabelSources } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { ACCOUNTS_FILE, LABELS_FILE, writeDataFile, writeTransactions } from "./storage.ts";

const NOT_IMPORTED = "That account wasn't created by an import.";
const NO_IMPORT = "That import no longer exists.";

// FACTORY:BEGIN months-of
/**
 * The transactions grouped by month (date.slice(0, 7)), each month's in the given order.
 */
function monthsOf(transactions: Transaction[]): Map<string, Transaction[]> {
  throw new Error("not implemented");
}
// FACTORY:END months-of

// FACTORY:BEGIN save-import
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
// FACTORY:END save-import

// FACTORY:BEGIN remove-import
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
// FACTORY:END remove-import
