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

Already imported or declared in the file: NOT_IMPORTED, NO_IMPORT, isImportedAccount(id), changedMonths, ChangeError, readLabelSources, enqueue, ACCOUNTS_FILE, LABELS_FILE, writeDataFile, writeTransactions.
```ts
function enqueue<T>(task: () => Promise<T>): Promise<T>;
function readLabelSources(dir: string): Promise<{ accounts: Account[]; labels: Record<string, Label>; rules: unknown; transactions: Transaction[] }>;
// Returns only the months that changed; a month left empty maps to [].
function changedMonths(months: Map<string, Transaction[]>, upserts: Transaction[], removed: string[]): Map<string, Transaction[]>;
function writeDataFile(dir: string, file: typeof ACCOUNTS_FILE | typeof LABELS_FILE, value: ...): Promise<void>;
function writeTransactions(dir: string, month: string, transactions: Transaction[]): Promise<void>;
class ChangeError extends Error { constructor(status: 400 | 404, message: string) }
type Account = { id: string; name: string; institution: string; type: "checking"|"savings"|"credit"|"loan"; balanceCents: number; creditLimitCents: number | null };
type Transaction = { id: string; accountId: string; date: string; amountCents: number; description: string; merchant: string | null; pending: boolean; pendingTransactionId: string | null };
type SaveImportInput = {
  importId: string;
  account: { kind: "existing"; id: string; balanceCents: number | null }
    | { kind: "new"; name: string; institution: string; type: Account["type"]; balanceCents: number };
  rows: { date: string; description: string; amountCents: number }[];
};
```

## Tests

packages/server/src/imports.test.ts

## Constraints

Use only what the target file already imports and declares, plus the functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`). Inputs never changed.
Everything you need is in this brief: DO NOT read or search any file. Think briefly and call write_function at once.
