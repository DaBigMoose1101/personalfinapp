// The read-only data behind the dashboard.
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
import type { DataSet } from "@finapp/shared/reports";
import type { Transaction } from "@finapp/shared/schemas";
import {
  ACCOUNTS_FILE,
  LABELS_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
} from "./storage.ts";

// FACTORY:BEGIN read-data-set
/**
 * Reads one data set directory (`dir`) through storage.ts: accounts (ACCOUNTS_FILE, file
 * order), labels (LABELS_FILE) and transactions (every month from listTransactionMonths, oldest
 * month first, each month in file order; not sorted otherwise). Missing files or a missing
 * directory give empty values. Writes and creates nothing. Storage errors (DataFileError and
 * file system errors) pass through unchanged.
 */
export async function readDataSet(dir: string): Promise<DataSet> {
  const accounts = await readDataFile(dir, ACCOUNTS_FILE);
  const labels = await readDataFile(dir, LABELS_FILE);
  const months = await listTransactionMonths(dir);
  const transactions: Transaction[] = [];
  for (const month of months) {
    const monthTransactions = await readTransactions(dir, month);
    transactions.push(...monthTransactions);
  }
  return { accounts, transactions, labels };
}
// FACTORY:END read-data-set

// FACTORY:BEGIN read-overview
/**
 * Reads one data set directory (`dir`) through storage.ts and builds the Overview:
 * - accounts: ACCOUNTS_FILE, in file order;
 * - transactions: every month from listTransactionMonths, sorted by `date` then `id`, both
 *   descending (plain string comparison with < and >, not localeCompare). Each gets `category`
 *   from LABELS_FILE: the category of labels[id] if Object.hasOwn(labels, id), else null;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors (DataFileError and file system errors) pass through unchanged.
 * Reads the data with readDataSet.
 */
export async function readOverview(dir: string): Promise<Overview> {
  const { accounts, labels, transactions } = await readDataSet(dir);
  const sortedTransactions = [...transactions].sort((a, b) => {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    if (a.id < b.id) return 1;
    if (a.id > b.id) return -1;
    return 0;
  });
  const overviewTransactions: OverviewTransaction[] = sortedTransactions.map((tx) => ({
    ...tx,
    category: Object.hasOwn(labels, tx.id) ? labels[tx.id]!.category : null,
  }));
  const cashFlow = monthlyCashFlow(accounts, sortedTransactions, labels);
  return { accounts, transactions: overviewTransactions, cashFlow };
}
// FACTORY:END read-overview
