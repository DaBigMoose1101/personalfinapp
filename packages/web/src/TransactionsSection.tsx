import { formatCents } from "@finapp/shared/money";
import type { OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { useState, type ReactElement } from "react";
import { categoryLabel, formatDay } from "./format.ts";
import { searchTransactions } from "./search.ts";

/** How many rows are shown at first, and how many "Show more" adds. */
const PAGE_SIZE = 50;

// FACTORY:BEGIN transaction-table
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
                <td className="date">{formatDay(tx.date)}</td>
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
// FACTORY:END transaction-table

// FACTORY:BEGIN transactions-section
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
// FACTORY:END transactions-section
