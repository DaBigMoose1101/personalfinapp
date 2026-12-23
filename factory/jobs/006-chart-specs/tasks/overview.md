target: packages/server/src/overview.ts
markers: sort-charts, read-overview

## Functions

### sort-charts

```ts
/**
 * A new array with the charts sorted by spec.title, then id, both ascending with plain < (not
 * localeCompare). Does not change its input.
 */
export function sortCharts<T extends { id: string; spec: ChartSpec }>(charts: readonly T[]): T[] {
  throw new Error("not implemented");
}
```

### read-overview

```ts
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
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

```ts
export async function readOverview(dir: string): Promise<Overview> {
  const sources = await readLabelSources(dir);
  const effective = effectiveLabels(sources);

  // Sort transactions by date then id, both descending
  const sortedTransactions = [...sources.transactions].sort((a, b) => {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    if (a.id < b.id) return 1;
    if (a.id > b.id) return -1;
    return 0;
  });

  // Build overview transactions with category from effective labels
  const overviewTransactions: OverviewTransaction[] = sortedTransactions.map((tx) => ({
    ...tx,
    category: Object.hasOwn(effective, tx.id) ? effective[tx.id]!.category : null,
  }));

  // Read categories from CATEGORIES_FILE
  const categories = await readDataFile(dir, CATEGORIES_FILE);

  // Cash flow and spending
  const cashFlow = monthlyCashFlow(sources.accounts, sortedTransactions, effective);
  const spending = spendingByMonth({
    accounts: sources.accounts,
    transactions: sortedTransactions,
    labels: effective,
  });

  // Rules: one per entry of sources.rules, sorted by merchant
  const rules: Overview["rules"] = Object.entries(sources.rules)
    .map(([merchant, category]) => ({
      merchant,
      category,
      matching: ruleEffect(sources, merchant, category).matching,
    }))
    .sort((a, b) => (a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0));

  // Rule proposals: one per waiting proposal, sorted by merchant
  const proposals = await listRuleProposals(dir);
  const ruleProposals: Overview["ruleProposals"] = proposals
    .map(({ id, proposal }) => {
      const { matching, changing } = ruleEffect(sources, proposal.merchant, proposal.category);
      return {
        id,
        merchant: proposal.merchant,
        category: proposal.category,
        matching,
        changing,
      };
    })
    .sort((a, b) => (a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0));

  return {
    accounts: sources.accounts,
    transactions: overviewTransactions,
    cashFlow,
    categories,
    spending,
    rules,
    ruleProposals,
  };
}
```

## Context

`currentRevision(): number` (queue.ts), `listCharts(dir): Promise<{ id: string; spec: ChartSpec }[]>` (storage.ts) and `chartData(data, spec)` (shared/src/charts.ts) are imported. `Overview` (packages/shared/src/overview.ts) now also has `revision: number` and `charts: { id; spec; data }[]`.

## Tests

packages/server/src/charts.test.ts, "charts in the overview" and "raises the revision"; packages/server/src/overview.test.ts.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

