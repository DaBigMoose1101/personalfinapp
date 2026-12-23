target: packages/web/src/TransactionsSection.tsx
markers: category-select, transaction-table, transactions-section

## Functions
```ts
/**
 * The category cell's control. A controlled <select className="category"> with
 * value={transaction.category ?? ""} and aria-label `Category for <shown>, <formatDay(date)>`,
 * where <shown> is the merchant; if null, the description; if that is "" too, "No description".
 * Options: only when category is null, first <option value="" disabled>Unlabeled</option>; then
 * one per CATEGORIES entry followed by one per `categories` entry (the user's own), value the
 * category and text categoryLabel(category).
 * Choosing calls onChange("/api/label", { transactionId: transaction.id, category }). While
 * `saving`, it has aria-disabled="true" (never the disabled attribute, so it keeps keyboard
 * focus) and changes are ignored. Since it is controlled, it shows the old value until the data
 * changes.
 */
function CategorySelect({
  transaction,
  categories,
  saving,
  onChange,
}: {
  transaction: OverviewTransaction;
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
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
 *     - <CategorySelect transaction categories saving onChange>
 *     - the name of the account whose id is accountId, or "Unknown account"
 *     - formatCents(amountCents), className "amount"
 * All text is rendered as React text (never dangerouslySetInnerHTML). No inline styles.
 */
function TransactionTable({
  transactions,
  accounts,
  categories,
  saving,
  onChange,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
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
 * `categories`, `saving` and `onChange` are passed on to the table's category controls.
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
  categories,
  saving,
  onChange,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
```

## Context
CATEGORIES, categoryLabel, formatDay are imported.
Previous body of category-select (change only what the doc comment now adds):
```ts
function CategorySelect({
  transaction,
  saving,
  onChange,
}: {
  transaction: OverviewTransaction;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  const shown = transaction.merchant ?? (transaction.description || "No description");
  const ariaLabel = `Category for ${shown}, ${formatDay(transaction.date)}`;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (saving) return;
    onChange("/api/label", { transactionId: transaction.id, category: e.target.value as Category });
  };

  return (
    <select
      className="category"
      value={transaction.category ?? ""}
      aria-label={ariaLabel}
      aria-disabled={saving ? "true" : undefined}
      onChange={handleChange}
    >
      {transaction.category === null && <option value="" disabled>Unlabeled</option>}
      {CATEGORIES.map((cat) => (
        <option key={cat} value={cat}>
          {categoryLabel(cat)}
        </option>
      ))}
    </select>
  );
}

```
Previous body of transaction-table (change only what the doc comment now adds):
```ts
function TransactionTable({
  transactions,
  accounts,
  saving,
  onChange,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
  saving: boolean;
  onChange: Change;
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
                <td className="date">{formatDay(tx.date)}</td>
                <td>
                  {descriptionText}
                  {tx.pending && <span className="pending">{" "}Pending</span>}
                </td>
                <td>
                  <CategorySelect transaction={tx} saving={saving} onChange={onChange} />
                </td>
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
Previous body of transactions-section (change only what the doc comment now adds):
```ts
export function TransactionsSection({
  transactions,
  accounts,
  saving,
  onChange,
}: {
  transactions: OverviewTransaction[];
  accounts: Account[];
  saving: boolean;
  onChange: Change;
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
    countText = `${matches.length} of ${total} ${singular}`;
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
          <TransactionTable transactions={shown} accounts={accounts} saving={saving} onChange={onChange} />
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


## Tests
packages/web/src/changes.test.tsx, App.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

