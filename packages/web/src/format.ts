// How values are shown on the dashboard.
import { formatCents } from "@finapp/shared/money";
import type { Account, Category } from "@finapp/shared/schemas";

// FACTORY:BEGIN format-day
/**
 * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
 * time zone never changes the day. `date` is a real YYYY-MM-DD date.
 */
export function formatDay(date: string): string {
  throw new Error("not implemented");
}
// FACTORY:END format-day

// FACTORY:BEGIN format-month
/**
 * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
 */
export function formatMonth(month: string): string {
  throw new Error("not implemented");
}
// FACTORY:END format-month

// FACTORY:BEGIN category-label
/**
 * A category as words: the first letter capitalized and every "_" replaced by a space, so
 * "card_payment" gives "Card payment" and "dining" gives "Dining". null gives "Unlabeled".
 */
export function categoryLabel(category: Category | null): string {
  throw new Error("not implemented");
}
// FACTORY:END category-label

// FACTORY:BEGIN format-balance
/**
 * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
 * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
 * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
 */
export function formatBalance(account: Account): string {
  throw new Error("not implemented");
}
// FACTORY:END format-balance
