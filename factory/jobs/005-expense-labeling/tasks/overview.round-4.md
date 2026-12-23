target: packages/server/src/overview.ts
markers: read-overview

## Functions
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
 */
export async function readOverview(dir: string): Promise<Overview> {
  throw new Error("not implemented");
}
```

## Context
CATEGORIES_FILE and readDataFile: packages/server/src/storage.ts.
Previous body of read-overview (change only what the doc comment now adds):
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
    spending,
    rules,
    ruleProposals,
  };
}

```


## Tests
packages/server/src/overview.test.ts, labeling.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

