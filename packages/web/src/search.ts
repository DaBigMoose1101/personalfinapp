// The transaction search box.
import { formatCents } from "@finapp/shared/money";
import type { OverviewTransaction } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import { categoryLabel, formatDay } from "./format.ts";

// FACTORY:BEGIN search-transactions
/**
 * The transactions matching `query`, in their given order. The query is split on whitespace
 * into words. A transaction matches if every word appears, ignoring letter case, in at least
 * one of these fields (different words may match different fields; one word never spans two):
 * - merchant (may be null)
 * - description
 * - the name of the account whose id is accountId (there may be none)
 * - categoryLabel(category)
 * - date as YYYY-MM-DD
 * - formatDay(date)
 * - formatCents(amountCents), such as "-$1,650.00"
 * - that amount without "$" and commas, such as "-1650.00"
 * Words are plain text, never patterns (use String includes, no RegExp built from the query).
 * A blank query matches everything. Changes none of its inputs.
 */
export function searchTransactions(
  transactions: OverviewTransaction[],
  accounts: Account[],
  query: string,
): OverviewTransaction[] {
  const words = query.trim().split(/\s+/).filter((w) => w.length > 0);

  if (words.length === 0) {
    return transactions;
  }

  const accountMap = new Map<string, string>();
  for (const acc of accounts) {
    accountMap.set(acc.id, acc.name);
  }

  return transactions.filter((tx) => {
    const accountName = accountMap.get(tx.accountId) ?? "";
    const catLbl = categoryLabel(tx.category);
    const formattedAmount = formatCents(tx.amountCents);
    const plainAmount = formattedAmount.replace(/[$,]/g, "");
    const formattedDay = formatDay(tx.date);

    const fields = [
      tx.merchant ?? "",
      tx.description,
      accountName,
      catLbl,
      tx.date,
      formattedDay,
      formattedAmount,
      plainAmount,
    ];

    return words.every((word) => {
      const lowerWord = word.toLowerCase();
      return fields.some((field) => field.toLowerCase().includes(lowerWord));
    });
  });
}
// FACTORY:END search-transactions
