target: packages/web/src/TransactionsSection.tsx
markers: transaction-table

## Current code
```tsx
/**
 * The table of the given transactions, all of them, in order:
 * <div className="table-scroll" tabIndex={0}>
 *   <table aria-label="Transactions">
 *     a <thead> row of <th scope="col">: Date, Description, Category, Account, Amount
 *     (Amount has className "amount")
 *     a <tbody> with one <tr> per transaction (key: id) of <td>:
 *     - formatDay(date), className "date"
 *     - merchant; if null, description; if that is "" too, "No description". For a pending
 *       transaction it is followed by <span className="pending">Pending</span> (preceded by a
 *       space text, {" "})
 *     - categoryLabel(category)
 *     - the name of the account whose id is accountId, or "Unknown account"
 *     - formatCents(amountCents), className "amount"
 * All text is rendered as React text (never dangerouslySetInnerHTML). No inline styles.
 */
function TransactionTable({
  transactions,
  accounts,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
}): ReactElement {
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="Transactions">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Description</th>
            <th scope="col">Category</th>
            <th scope="col">Account</th>
            <th scope="col" className="amount">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => {
            const descriptionText = tx.merchant ?? (tx.description || "No description");
            return (
              <tr key={tx.id}>
                <td>{formatDay(tx.date)}</td>
                <td>
                  {descriptionText}
                  {tx.pending && <span className="pending">{" "}Pending</span>}
                </td>
                <td>{categoryLabel(tx.category)}</td>
                <td>{accountMap.get(tx.accountId) ?? "Unknown account"}</td>
                <td className="amount">{formatCents(tx.amountCents)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
```

## Output
```
marks the date cells, which the stylesheet keeps on one line: expected false to be true
```

## Diagnosis
The date cell has no class, so dates wrap. The doc comment now asks for className "date" on it.

## Fix
1. Change `<td>{formatDay(tx.date)}</td>` to `<td className="date">{formatDay(tx.date)}</td>`. Change nothing else.

## Context
Imports are at the top of the file. The `.date` style already exists.

## Tests
packages/web/src/App.test.tsx, the "App loaded" block

## Constraints
TypeScript. No new imports or functions; keep the signature and doc comment. No inline styles.
