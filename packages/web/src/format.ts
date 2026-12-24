// How values are shown on the dashboard.
import { CATEGORIES } from "@finapp/shared/categories";
import { formatCents } from "@finapp/shared/money";
import type { Account, Category } from "@finapp/shared/schemas";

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

/**
 * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
 * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
 * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
 */
export function categoryLabel(category: Category | null): string {
  if (category === null) return "Unlabeled";
  if ((CATEGORIES as readonly string[]).includes(category)) {
    return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
  }
  return category;
}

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

// FACTORY:BEGIN format-date-time
/**
 * An ISO date-time as local date and time, without seconds, in the dashboard's style:
 * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
 * timeStyle: "short" }). `iso` is a valid date-time.
 */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}
// FACTORY:END format-date-time
