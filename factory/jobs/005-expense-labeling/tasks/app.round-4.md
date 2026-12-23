target: packages/web/src/App.tsx
markers: dashboard

## Functions
```ts
/**
 * The loaded data.
 * No accounts and no transactions:
 *   <section className="empty-state"> with <h2>No accounts yet</h2> and
 *   <p>Run npm run sample-data in the project folder, then reload this page.</p>
 * Otherwise a fragment:
 *   <p className="note">Showing sample data. These accounts and transactions are made up.</p>,
 *   <AccountsSection accounts>, <CashFlowSection cashFlow>,
 *   <SpendingSection spending>,
 *   <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
 *   <CategoriesSection categories={overview.categories} saving onChange>,
 *   <TransactionsSection transactions accounts categories={overview.categories} saving onChange>,
 *   in that order.
 */
function Dashboard({
  overview,
  saving,
  onChange,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
```

## Context
CategoriesSection({ categories, saving, onChange }): packages/web/src/CategoriesSection.tsx.
Previous body of dashboard (change only what the doc comment now adds):
```ts
function Dashboard({
  overview,
  saving,
  onChange,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  if (overview.accounts.length === 0 && overview.transactions.length === 0) {
    return (
      <section className="empty-state">
        <h2>No accounts yet</h2>
        <p>Run npm run sample-data in the project folder, then reload this page.</p>
      </section>
    );
  }
  return (
    <>
      <p className="note">Showing sample data. These accounts and transactions are made up.</p>
      <AccountsSection accounts={overview.accounts} />
      <CashFlowSection cashFlow={overview.cashFlow} />
      <SpendingSection spending={overview.spending} />
      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />
      <TransactionsSection transactions={overview.transactions} accounts={overview.accounts} saving={saving} onChange={onChange} />
    </>
  );
}

```


## Tests
packages/web/src/App.test.tsx, changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

