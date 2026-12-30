import { CATEGORIES } from "@finapp/shared/categories";
import { formatCents } from "@finapp/shared/money";
import { EMAIL_ACCOUNT_ID } from "@finapp/shared/receipts";
import type { OverviewTransaction } from "@finapp/shared/overview";
import type { Account, Category } from "@finapp/shared/schemas";
import { useState, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { categoryLabel, formatDay } from "./format.ts";
import { searchTransactions } from "./search.ts";

/** How many rows are shown at first, and how many "Show more" adds. */
const PAGE_SIZE = 50;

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
      {categories.map((cat) => (
        <option key={cat} value={cat}>
          {cat}
        </option>
      ))}
    </select>
  );
}

// FACTORY:BEGIN receipt-note
/**
 * What a transaction's email receipt adds under its name. null when transaction.receipt is null.
 * Otherwise a <div className="receipt-note"> with a <p> and a <button type="button">, where
 * receipt = transaction.receipt:
 * - bank transaction (accountId is not EMAIL_ACCOUNT_ID): <p> is the one string
 *   `Receipt: <merchant>, <formatDay(date)>, "<subject>"`; the button's text is "Not this receipt",
 *   its aria-label `Not this receipt: <merchant>, <formatDay(receipt.date)>`, and a click calls
 *   onChange("/api/receipts/unmatch", { id: receipt.id });
 * - email expense (accountId is EMAIL_ACCOUNT_ID): <p> is `From the email "<subject>"`; the button's
 *   text is "Remove", its aria-label `Remove expense: <merchant>, <formatDay(receipt.date)>`, and
 *   a click does not remove (removing is permanent): it asks. While asking, that button is replaced
 *   by <p>Remove this expense? That email can't be submitted again.</p>, a "Remove" button
 *   (aria-label `Confirm removing expense: ...`) which calls onChange("/api/receipts/reject",
 *   { id: receipt.id }) and stops asking, and a "Cancel" button (autoFocus, aria-label `Cancel
 *   removing expense: ...`) which stops asking and gives the focus back to "Remove".
 * While `saving` the button has aria-disabled="true" (never the disabled attribute) and clicks do
 * nothing. All email text is React text.
 */
function ReceiptNote({ transaction, saving, onChange }: { transaction: OverviewTransaction; saving: boolean; onChange: Change }): ReactElement | null {
  const [asking, setAsking] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const receipt = transaction.receipt;
  if (receipt === null) return null;

  const isEmailExpense = transaction.accountId === EMAIL_ACCOUNT_ID;
  const { merchant, date: receiptDate, subject, id: receiptId } = receipt;

  const handleClick = () => {
    if (saving) return;
    if (isEmailExpense) {
      setAsking(true);
    } else {
      onChange("/api/receipts/unmatch", { id: receiptId });
    }
  };

  return (
    <div className="receipt-note">
      <p>
        {isEmailExpense
          ? `From the email "${subject}"`
          : `Receipt: ${merchant}, ${formatDay(receiptDate)}, "${subject}"`}
      </p>
      {isEmailExpense && asking ? (
        <>
          <p>Remove this expense? That email can't be submitted again.</p>
          <button
            type="button"
            onClick={() => {
              if (!saving) {
                onChange("/api/receipts/reject", { id: receiptId });
                setAsking(false);
              }
            }}
            aria-disabled={saving ? "true" : undefined}
            aria-label={`Confirm removing expense: ${merchant}, ${formatDay(receiptDate)}`}
          >
            Remove
          </button>
          <button type="button" autoFocus onClick={() => { setCancelled(true); setAsking(false); }} aria-label={`Cancel removing expense: ${merchant}, ${formatDay(receiptDate)}`}>
            Cancel
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          autoFocus={cancelled}
          aria-disabled={saving ? "true" : undefined}
          aria-label={isEmailExpense
            ? `Remove expense: ${merchant}, ${formatDay(receiptDate)}`
            : `Not this receipt: ${merchant}, ${formatDay(receiptDate)}`}
        >
          {isEmailExpense ? "Remove" : "Not this receipt"}
        </button>
      )}
    </div>
  );
}
// FACTORY:END receipt-note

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
 *       space text, {" "}), then <ReceiptNote transaction saving onChange>
 *     - <CategorySelect transaction categories saving onChange>
 *     - the name of the account whose id is accountId ("Email receipt" for EMAIL_ACCOUNT_ID), or
 *       "Unknown account"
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
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  accountMap.set(EMAIL_ACCOUNT_ID, "Email receipt");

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
                  <ReceiptNote transaction={tx} saving={saving} onChange={onChange} />
                </td>
                <td>
                  <CategorySelect transaction={tx} categories={categories} saving={saving} onChange={onChange} />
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
          <TransactionTable transactions={shown} accounts={accounts} categories={categories} saving={saving} onChange={onChange} />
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
