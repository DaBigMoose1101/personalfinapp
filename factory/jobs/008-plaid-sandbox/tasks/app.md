target: packages/web/src/App.tsx
markers: dashboard

## Functions

```ts
// FACTORY:BEGIN dashboard
/**
 * The loaded data, as a fragment with two children, always in these two places so that
 * BanksSection keeps its state when the first accounts arrive:
 * 1. overview.dataSet === "sandbox" ? <BanksSection token={token} onLocked={onLocked} /> : null
 * 2. the rest:
 *    - no accounts and no transactions: <section className="empty-state"> with
 *      <h2>No accounts yet</h2> and, in sample, <p>Run npm run sample-data in the project folder,
 *      then reload this page.</p> or, in sandbox,
 *      <p>Connect a bank to see its accounts and transactions.</p>
 *    - otherwise a fragment of, in order:
 *      <p className="note"> with, in sample, "Showing sample data. These accounts and transactions
 *      are made up." or, in sandbox, "Showing Plaid sandbox data. These banks and transactions are
 *      made up.",
 *      <ChatSection token onLocked>,
 *      <AccountsSection accounts>, <CashFlowSection cashFlow>,
 *      <SpendingSection spending>,
 *      <ChartsSection charts={overview.charts} saving onChange>,
 *      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
 *      <CategoriesSection categories={overview.categories} saving onChange>,
 *      <TransactionsSection transactions accounts categories={overview.categories} saving onChange>.
 */
function Dashboard({
  overview,
  saving,
  onChange,
  token,
  onLocked,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
  token: string;
  onLocked: () => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END dashboard
```

## Context

- All section components and BanksSection are imported at the top of the file. BanksSection props: { token, onLocked }.

## Tests

packages/web/src/banks.test.tsx (the sandbox dashboard) and packages/web/src/App.test.tsx

## Constraints

No new imports. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
