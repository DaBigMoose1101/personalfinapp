target: packages/web/src/App.tsx
markers: dashboard

## Current code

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
  const isSandbox = overview.dataSet === "sandbox";
  const hasData = overview.accounts.length > 0 || overview.transactions.length > 0;

  return (
    <>
      {isSandbox ? <BanksSection token={token} onLocked={onLocked} /> : null}
      {hasData ? (
        <>
          <p className="note">
            {isSandbox
              ? "Showing Plaid sandbox data. These banks and transactions are made up."
              : "Showing sample data. These accounts and transactions are made up."}
          </p>
          <ChatSection token onLocked />
          <AccountsSection accounts={overview.accounts} />
          <CashFlowSection cashFlow={overview.cashFlow} />
          <SpendingSection spending={overview.spending} />
          <ChartsSection charts={overview.charts} saving={saving} onChange={onChange} />
          <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />
          <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />
          <TransactionsSection
            transactions={overview.transactions}
            accounts={overview.accounts}
            categories={overview.categories}
            saving={saving}
            onChange={onChange}
          />
        </>
      ) : (
        <section className="empty-state">
          <h2>No accounts yet</h2>
          <p>
            {isSandbox
              ? "Connect a bank to see its accounts and transactions."
              : "Run npm run sample-data in the project folder, then reload this page."}
          </p>
        </section>
      )}
    </>
  );
}
// FACTORY:END dashboard
```

## Diagnosis and fixes (with the output seen)

`error TS2322: Type 'boolean' is not assignable to type 'string'` and the test "locks the page when the chat gets 401": `onLockedRef.current is not a function`.
1. `<ChatSection token onLocked />` passes booleans. It must be `<ChatSection token={token} onLocked={onLocked} />`.

## Context

Nothing else.

## Tests

packages/web/src/chat.test.tsx Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
