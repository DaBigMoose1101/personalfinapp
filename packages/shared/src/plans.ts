// Budgets and goals math. Types only from schemas, so the web bundle has no zod.
import { flowOf } from "./cash-flow.ts";
import type { DataSet } from "./reports.ts";

/** The most goal names, approved and suggested together. */
export const MAX_GOALS = 20;

// FACTORY:BEGIN spent-by-category
/**
 * What was spent per category in one calendar month ("YYYY-MM", the first 7 characters of a
 * transaction's date): the sum of flowOf(account type, amountCents, category).outCents over that
 * month's transactions, by category. The category is data.labels[tx.id].category only if
 * Object.hasOwn(data.labels, tx.id) (so an id such as "constructor" is safe); the account type is
 * that of the account with tx.accountId, undefined if there is none. Skipped: unlabeled
 * transactions, and those whose outCents is 0 (so transfers and money in add no entry). Refunds
 * can make a sum negative. A sum is never -0 (it can be 0 when a refund cancels a purchase).
 * `month` null gives an empty map. Changes none of its input. Never throws.
 */
export function spentByCategory(data: DataSet, month: string | null): Map<string, number> {
  throw new Error("not implemented");
}
// FACTORY:END spent-by-category
