// The read-only data behind the dashboard.
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import type { Overview } from "@finapp/shared/overview";
import {
  ACCOUNTS_FILE,
  LABELS_FILE,
  listTransactionMonths,
  readDataFile,
  readTransactions,
} from "./storage.ts";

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
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
// FACTORY:END read-overview
