import { CATEGORIES } from "@finapp/shared/categories";
import { formatCents } from "@finapp/shared/money";
import type { OverviewTransaction } from "@finapp/shared/overview";
import type { Account, Category } from "@finapp/shared/schemas";
import { useState, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { categoryLabel, formatDay } from "./format.ts";
import { searchTransactions } from "./search.ts";

/** How many rows are shown at first, and how many "Show more" adds. */
const PAGE_SIZE = 50;

// FACTORY:BEGIN category-select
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
// FACTORY:END category-select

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
// FACTORY:END transactions-section
