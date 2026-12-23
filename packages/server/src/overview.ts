// Reading a data set: the data behind the dashboard, the reports and the changes.
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { chartData } from "@finapp/shared/charts";
import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
import { effectiveLabels, ruleEffect, type LabelSources } from "@finapp/shared/labels";
import { spendingByMonth, type DataSet } from "@finapp/shared/reports";
import type { Account, ChartSpec, Transaction } from "@finapp/shared/schemas";
import {
  ACCOUNTS_FILE,
  CATEGORIES_FILE,
  LABELS_FILE,
  listCharts,
  listRuleProposals,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  RULES_FILE,
} from "./storage.ts";
import { currentRevision } from "./queue.ts";

/**
 * The raw stored data of one data set directory (`dir`), read through storage.ts: accounts
 * (ACCOUNTS_FILE, file order), labels (LABELS_FILE, as stored), rules (RULES_FILE) and
 * transactions (every month from listTransactionMonths, oldest month first, each month in file
 * order). Missing files or a missing directory give empty values. Writes and creates nothing.
 * Storage errors (DataFileError and file system errors) pass through unchanged.
 */
export async function readLabelSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
  const [accounts, labels, rules] = await Promise.all([
    readDataFile(dir, ACCOUNTS_FILE),
    readDataFile(dir, LABELS_FILE),
    readDataFile(dir, RULES_FILE),
  ]);

  const months = await listTransactionMonths(dir);
  const transactions: Transaction[] = [];
  for (const month of months) {
    const monthTransactions = await readTransactions(dir, month);
    transactions.push(...monthTransactions);
  }

  return { accounts, labels, rules, transactions };
}

/**
 * What the reports use: readLabelSources(dir), with `labels` replaced by
 * effectiveLabels(sources), so every report follows the approved rules. Returns only
 * { accounts, transactions, labels }. Writes and creates nothing.
 */
export async function readDataSet(dir: string): Promise<DataSet> {
  const sources = await readLabelSources(dir);
  return {
    accounts: sources.accounts,
    transactions: sources.transactions,
    labels: effectiveLabels(sources),
  };
}

// FACTORY:BEGIN sort-charts
/**
 * A new array with the charts sorted by spec.title, then id, both ascending with plain < (not
 * localeCompare). Does not change its input.
 */
export function sortCharts<T extends { id: string; spec: ChartSpec }>(charts: readonly T[]): T[] {
  throw new Error("not implemented");
}
// FACTORY:END sort-charts

// FACTORY:BEGIN read-overview
/**
 * Builds the Overview of one data set directory from readLabelSources(dir) and
 * listRuleProposals(dir), with labels = effectiveLabels(sources):
 * - accounts: in file order;
 * - transactions: sorted by `date` then `id`, both descending (plain string comparison with < and
 *   >, not localeCompare). Each gets `category`: that of labels[id] if Object.hasOwn(labels, id),
 *   else null;
 * - categories: CATEGORIES_FILE, as stored;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels);
 * - spending: spendingByMonth({ accounts, transactions, labels });
 * - rules: one { merchant, category, matching } per entry of sources.rules (Object.entries),
 *   matching from ruleEffect(sources, merchant, category);
 * - ruleProposals: one { id, merchant, category, matching, changing } per waiting proposal,
 *   the counts from ruleEffect.
 * rules and ruleProposals are sorted by merchant with plain < (not localeCompare).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors pass through unchanged.
 * Also:
 * - revision: currentRevision(), read BEFORE any file (the first statement), so a change made
 *   during the read causes one more refresh instead of being missed;
 * - charts: listCharts(dir) in sortCharts order, each { id, spec, data: chartData({ accounts,
 *   transactions: the sorted transactions, labels: effective }, spec) }.
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
// FACTORY:END read-overview
