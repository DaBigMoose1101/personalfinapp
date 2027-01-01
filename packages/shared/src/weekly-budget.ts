// This calendar week's budget, worked out from the spending limit's numbers, following the "Spending
// limit" rule in docs/architecture.md. Pure: nothing is stored, nothing reads the clock, and no
// input is changed. Money is integer cents and never -0. Only types from schemas, so the web
// bundle has no zod.
import { dayDate, dayNumber, detectItems, otherSpending } from "./forecast.ts";
import type { DataSet } from "./reports.ts";
import { limitItems, monthBounds, savingsData } from "./spending-limit.ts";

export type WeeklyBudget = {
  /** The month of today, such as "2026-12". */
  month: string;
  /** The first day covered, included. */
  firstDate: string;
  /** The last day covered, included. */
  lastDate: string;
  /** The newest transaction date; null without transactions. */
  newestDate: string | null;
  /** At least 0. */
  spentCents: number;
  /** Null without recurring income. */
  budget: null | {
    /** May be negative. */
    leftAtStartCents: number;
    /** firstDate to the month's last day, both included. */
    daysLeft: number;
    /** firstDate to lastDate, both included: 1 to 7. */
    days: number;
    /** At least 0. */
    budgetCents: number;
    /** budgetCents - spentCents; negative means over. */
    remainingCents: number;
    /** At least 0, for the whole month as of now. */
    shortfallCents: number;
  };
};

// FACTORY:BEGIN week-dates
/**
 * The days of today's calendar week (Monday to Sunday) that lie in today's month. `today` is a
 * valid "YYYY-MM-DD" date. With { first, last } = monthBounds(today) and n = dayNumber(today),
 * Monday is the day n - ((n + 3) % 7) and Sunday is Monday + 6 (day numbers; turn them into dates
 * with dayDate). firstDate is the later of Monday and `first`; lastDate is the earlier of Sunday
 * and `last`. "2026-12-31" (a Thursday) gives { firstDate: "2026-12-28", lastDate: "2026-12-31" };
 * "2026-03-01" (a Sunday) gives "2026-03-01" for both. Never reads the clock; throws nothing.
 */
export function weekDates(today: string): { firstDate: string; lastDate: string } {
  throw new Error("not implemented");
}
// FACTORY:END week-dates

// FACTORY:BEGIN weekly-budget
/**
 * The budget for the days of weekDates(today). data.labels holds effective labels. `today` is a
 * valid "YYYY-MM-DD" date. Changes none of its inputs; never reads the clock; throws nothing; no
 * number is -0.
 * 1. { firstDate, lastDate } = weekDates(today); { first, last } = monthBounds(today);
 *    month = today.slice(0, 7).
 * 2. newestDate is the newest transaction date. No transactions: { month, firstDate, lastDate,
 *    newestDate: null, spentCents: 0, budget: null }.
 * 3. found = detectItems(data, newestDate) (newestDate, NOT today, so an old sync doesn't make a
 *    paycheck look ended). ids = a Set of all ids of all items of found.
 *    spentCents = otherSpending(data, ids, firstDate, lastDate).
 *    No item of found with direction "in": budget is null.
 * 4. saved = detectItems(savingsData(data), newestDate).
 *    items = limitItems(data, found, saved, first, newestDate, last), then keep ONLY the items
 *    with date >= first and date <= last (when the newest data is from another month, limitItems
 *    also returns dates outside this one).
 *    committed = the sum of amountCents of kind "income" minus the sums of kinds "bill", "debt"
 *    and "savings".
 * 5. leftAtStartCents = committed - (0 if firstDate === first, else otherSpending(data, ids,
 *    first, the day before firstDate)).
 * 6. days = dayNumber(lastDate) - dayNumber(firstDate) + 1;
 *    daysLeft = dayNumber(last) - dayNumber(firstDate) + 1;
 *    budgetCents = Math.floor(Math.max(0, leftAtStartCents) / daysLeft) * days;
 *    remainingCents = budgetCents - spentCents.
 * 7. shortfallCents = Math.max(0, -(committed - otherSpending(data, ids, first, last))).
 */
export function weeklyBudget(data: DataSet, today: string): WeeklyBudget {
  throw new Error("not implemented");
}
// FACTORY:END weekly-budget
