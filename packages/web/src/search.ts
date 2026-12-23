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
  throw new Error("not implemented");
}
// FACTORY:END search-transactions
