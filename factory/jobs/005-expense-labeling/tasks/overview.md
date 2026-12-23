target: packages/server/src/overview.ts
markers: read-label-sources, read-data-set, read-overview

## Functions
```ts
/**
 * The raw stored data of one data set directory (`dir`), read through storage.ts: accounts
 * (ACCOUNTS_FILE, file order), labels (LABELS_FILE, as stored), rules (RULES_FILE) and
 * transactions (every month from listTransactionMonths, oldest month first, each month in file
 * order). Missing files or a missing directory give empty values. Writes and creates nothing.
 * Storage errors (DataFileError and file system errors) pass through unchanged.
 */
export async function readLabelSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
  throw new Error("not implemented");
}
// 
/**
 * What the reports use: readLabelSources(dir), with `labels` replaced by
 * effectiveLabels(sources), so every report follows the approved rules. Returns only
 * { accounts, transactions, labels }. Writes and creates nothing.
 */
export async function readDataSet(dir: string): Promise<DataSet> {
  throw new Error("not implemented");
}
// 
/**
 * Builds the Overview of one data set directory from readLabelSources(dir) and
 * listRuleProposals(dir), with labels = effectiveLabels(sources):
 * - accounts: in file order;
 * - transactions: sorted by `date` then `id`, both descending (plain string comparison with < and
 *   >, not localeCompare). Each gets `category`: that of labels[id] if Object.hasOwn(labels, id),
 *   else null;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels);
 * - spending: spendingByMonth({ accounts, transactions, labels });
 * - rules: one { merchant, category, matching } per entry of sources.rules (Object.entries),
 *   matching from ruleEffect(sources, merchant, category);
 * - ruleProposals: one { id, merchant, category, matching, changing } per waiting proposal,
 *   the counts from ruleEffect.
 * rules and ruleProposals are sorted by merchant with plain < (not localeCompare).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors pass through unchanged.
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
// ```

## Context
Imports at the top of this file. effectiveLabels, ruleEffect, LabelSources: packages/shared/src/labels.ts. spendingByMonth, DataSet: packages/shared/src/reports.ts. Overview, OverviewRule, OverviewRuleProposal: packages/shared/src/overview.ts (the types are reached through Overview; do not import more). readDataFile, ACCOUNTS_FILE, LABELS_FILE, RULES_FILE, listTransactionMonths, readTransactions, listRuleProposals: packages/server/src/storage.ts.
listRuleProposals returns { id, proposal: { kind, merchant, category } }[]; do not include `kind` in the Overview.

The previous bodies, before rules existed:
```ts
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
```

## Tests
packages/server/src/overview.test.ts; describe("readLabelSources") and describe("readOverview") in packages/server/src/labeling.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

