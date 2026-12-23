target: packages/web/src/TransactionsSection.tsx
markers: transaction-table, transactions-section

## Current code
```ts
/**
 * The table of the given transactions, all of them, in order:
 * <div className="table-scroll" tabIndex={0}>
 *   <table aria-label="Transactions">
 *     a <thead> row of <th scope="col">: Date, Description, Category, Account, Amount
 *     (Amount has className "amount")
 *     a <tbody> with one <tr> per transaction (key: id) of <td>:
 *     - formatDay(date)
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
            const descriptionText = tx.merchant ?? tx.description || "No description";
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

/**
 * The searchable transaction list:
 * <section aria-labelledby="transactions-heading">
 *   <h2 id="transactions-heading">Transactions</h2>
 *   <label className="search">Search transactions <input type="search" value={query} .../></label>
 *   <p role="status">the count</p>
 *   then either <p>No transactions match your search.</p> (only when the query is not blank and
 *   nothing matches) or <TransactionTable> with the first `limit` matches, followed, only when
 *   there are more matches than are shown, by <button type="button">Show more</button>.
 * Matches are searchTransactions(transactions, accounts, query), filtered as the user types.
 * `limit` starts at PAGE_SIZE, "Show more" adds PAGE_SIZE, and every change of the query sets it
 * back to PAGE_SIZE.
 * The count is one string: "702 transactions", or, while the query is not blank,
 * "12 of 702 transactions" (matches of total). Use "transaction" when the total is 1.
 * No inline styles.
 */
export function TransactionsSection({
  transactions,
  accounts,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
}): ReactElement {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);

  const matches = searchTransactions(transactions, accounts, query);

  const total = transactions.length;
  const singular = total === 1 ? "transaction" : "transactions";

  let countText: string;
  if (query.trim() === "") {
    countText = `${total} ${singular}`;
  } else {
    const matchCount = matches.length;
    const matchSingular = matchCount === 1 ? "transaction" : "transactions";
    countText = `${matchCount} of ${total} ${matchSingular}`;
  }

  const shown = matches.slice(0, limit);
  const showMore = matches.length > limit;

  return (
    <section aria-labelledby="transactions-heading">
      <h2 id="transactions-heading">Transactions</h2>
      <label className="search">
        Search transactions{" "}
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(PAGE_SIZE);
          }}
        />
      </label>
      <p role="status">{countText}</p>
      {query.trim() !== "" && matches.length === 0 ? (
        <p>No transactions match your search.</p>
      ) : (
        <>
          <TransactionTable transactions={shown} accounts={accounts} />
          {showMore && (
            <button type="button" onClick={() => setLimit((prev) => prev + PAGE_SIZE)}>
              Show more
            </button>
          )}
        </>
      )}
    </section>
  );
}
```

## Output
```
TransactionsSection.tsx(53,37): TS5076 / [PARSE_ERROR] Logical expressions and coalesce expressions cannot be mixed
  const descriptionText = tx.merchant ?? tx.description || "No description";
words the count by the total: expected '1 of 120 transactions' (current code gives '1 of 120 transaction')
```
## Diagnosis
`??` and `||` need parentheses. The singular word must depend on the total only.
## Fix
1. In transaction-table write `tx.merchant ?? (tx.description || "No description")`.
2. In transactions-section delete `matchSingular` and `matchCount`, and use `countText = `${matches.length} of ${total} ${singular}`;`. Change nothing else.

## Context
Imports are at the top of the file.

## Tests
packages/web/src/App.test.tsx, the "App loaded" block

## Constraints
TypeScript, noUncheckedIndexedAccess on. No new imports or functions; keep signatures and doc comments. No `any`.
