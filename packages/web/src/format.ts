// How values are shown on the dashboard.
import { formatCents } from "@finapp/shared/money";
import type { Account, Category } from "@finapp/shared/schemas";

// FACTORY:BEGIN format-day
/**
 * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
 * time zone never changes the day. `date` is a real YYYY-MM-DD date.
 */
export function formatDay(date: string): string {
  const [year, month, day] = date.split("-");
  const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
// FACTORY:END format-day

// FACTORY:BEGIN format-month
/**
 * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
 */
export function formatMonth(month: string): string {
  const [year, mo] = month.split("-");
  const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
  return d.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}
// FACTORY:END format-month

// FACTORY:BEGIN category-label
/**
 * A category as words: the first letter capitalized and every "_" replaced by a space, so
 * "card_payment" gives "Card payment" and "dining" gives "Dining". null gives "Unlabeled".
 */
export function categoryLabel(category: Category | null): string {
  if (category === null) return "Unlabeled";
  return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
}
// FACTORY:END category-label

// FACTORY:BEGIN format-balance
/**
 * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
 * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
 * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
 */
export function formatBalance(account: Account): string {
  if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
    return formatCents(-account.balanceCents) + " owed";
  }
  return formatCents(account.balanceCents);
}
// FACTORY:END format-balance
