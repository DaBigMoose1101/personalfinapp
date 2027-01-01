// The chart form's values and the checks on them. Pure: no React and no zod.
import { cleanBankText } from "@finapp/shared/bank-text";
import { allowedChartTypes, allowedShows, sameChartSpec, showKey } from "@finapp/shared/charts";
import { cleanMerchant } from "@finapp/shared/labels";
import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
import type { ChartSpec } from "@finapp/shared/schemas";

/** What the form holds. In category, merchant and months it is text; "" means no filter. */
export type ChartDraft = {
  title: string;
  type: ChartSpec["type"];
  show: ChartSpec["show"];
  groupBy: ChartSpec["groupBy"];
  category: string;
  merchant: string;
  months: string;
};

/** What "Add a chart" starts with. */
export const NEW_CHART: ChartDraft = {
  title: "",
  type: "bar",
  show: ["out"],
  groupBy: "month",
  category: "",
  merchant: "",
  months: "12",
};

export const BAD_TITLE = "Enter a title of 1 to 80 characters, without long numbers.";
export const BAD_MONTHS = "Enter a whole number from 1 to 36.";
export const BAD_MERCHANT = "Choose a merchant that has transactions, or All.";
export const DUPLICATE_CHART = "You already have this exact chart.";

/** What stops the form from being sent; a missing key means no problem of that kind. */
export type ChartProblems = { title?: string; months?: string; merchant?: string; duplicate?: string };

// FACTORY:BEGIN draft-of
/**
 * A saved spec as the form's values: title, type, show and groupBy as they are (the order of
 * `show` is kept), category and merchant "" when the spec has none, months as String(months).
 */
export function draftOf(spec: ChartSpec): ChartDraft {
  throw new Error("not implemented");
}
// FACTORY:END draft-of

// FACTORY:BEGIN with-group-by
/**
 * A new draft with this groupBy. `type` is kept if it is in allowedChartTypes(groupBy), else
 * "bar". `show` is kept (the same values in the same order) if showKey(draft.show) is the showKey
 * of one of allowedShows(groupBy), else ["out"]. The other fields are kept. Does not change
 * `draft`.
 */
export function withGroupBy(draft: ChartDraft, groupBy: ChartSpec["groupBy"]): ChartDraft {
  throw new Error("not implemented");
}
// FACTORY:END with-group-by

// FACTORY:BEGIN read-draft
/**
 * Checks the typed fields. title and months are trimmed first.
 * - titleBad: the trimmed title is empty, longer than 80 (.length), or cleanBankText(title) is
 *   not the title.
 * - monthsBad: the trimmed months is not digits only (/^\d+$/), or its number is not 1 to 36.
 * - spec: null when monthsBad. Otherwise { title (trimmed, even when titleBad, for the preview),
 *   type, show, groupBy, months (a number) }, plus `category` and `merchant` only when not ""
 *   (leave the keys out otherwise; do not set them to undefined).
 * Throws nothing.
 */
export function readDraft(draft: ChartDraft): { spec: ChartSpec | null; titleBad: boolean; monthsBad: boolean } {
  throw new Error("not implemented");
}
// FACTORY:END read-draft

// FACTORY:BEGIN merchant-options
/**
 * The merchants the form offers: the distinct non-null cleanMerchant(tx.merchant) of
 * `transactions`, without "__proto__", sorted with plain sort().
 */
export function merchantOptions(transactions: OverviewTransaction[]): string[] {
  throw new Error("not implemented");
}
// FACTORY:END merchant-options

// FACTORY:BEGIN chart-problems
/**
 * What is wrong with a submitted draft, each key set only when it applies:
 * - title: BAD_TITLE when readDraft(draft).titleBad;
 * - months: BAD_MONTHS when readDraft(draft).monthsBad;
 * - merchant: BAD_MERCHANT when draft.merchant is not "" and not in `merchants`;
 * - duplicate: DUPLICATE_CHART when `adding` is true, there is no other problem, and some chart
 *   of `charts` is sameChartSpec as readDraft(draft).spec.
 * No problem at all gives {}.
 */
export function chartProblems(
  draft: ChartDraft,
  charts: OverviewChart[],
  merchants: string[],
  adding: boolean,
): ChartProblems {
  throw new Error("not implemented");
}
// FACTORY:END chart-problems
