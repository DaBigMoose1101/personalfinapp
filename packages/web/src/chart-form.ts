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
  return {
    title: spec.title,
    type: spec.type,
    show: spec.show,
    groupBy: spec.groupBy,
    category: spec.category ?? "",
    merchant: spec.merchant ?? "",
    months: String(spec.months),
  };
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
  const allowedTypes = allowedChartTypes(groupBy);
  const type = allowedTypes.includes(draft.type) ? draft.type : "bar";

  const allowed = allowedShows(groupBy);
  const currentKey = showKey(draft.show);
  const show: ChartDraft["show"] = allowed.some((s) => showKey(s) === currentKey) ? draft.show : ["out"];

  return {
    ...draft,
    type,
    show,
    groupBy,
  };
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
  const trimmedTitle = draft.title.trim();
  const trimmedMonths = draft.months.trim();

  const titleBad =
    trimmedTitle.length === 0 ||
    trimmedTitle.length > 80 ||
    cleanBankText(trimmedTitle) !== trimmedTitle;

  const monthsDigits = /^\d+$/.test(trimmedMonths);
  const monthsNum = monthsDigits ? Number(trimmedMonths) : NaN;
  const monthsBad = !monthsDigits || !Number.isFinite(monthsNum) || monthsNum < 1 || monthsNum > 36;

  if (monthsBad) {
    return { spec: null, titleBad, monthsBad: true };
  }

  const spec: ChartSpec = {
    title: trimmedTitle,
    type: draft.type,
    show: draft.show,
    groupBy: draft.groupBy,
    months: monthsNum,
  };

  if (draft.category !== "") {
    spec.category = draft.category;
  }

  if (draft.merchant !== "") {
    spec.merchant = draft.merchant;
  }

  return { spec, titleBad, monthsBad: false };
}
// FACTORY:END read-draft

// FACTORY:BEGIN merchant-options
/**
 * The merchants the form offers: the distinct non-null cleanMerchant(tx.merchant) of
 * `transactions`, without "__proto__", sorted with plain sort().
 */
export function merchantOptions(transactions: OverviewTransaction[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tx of transactions) {
    const cleaned = cleanMerchant(tx.merchant);
    if (cleaned === null || cleaned === "__proto__" || seen.has(cleaned)) {
      continue;
    }
    seen.add(cleaned);
    result.push(cleaned);
  }

  result.sort();
  return result;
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
  const problems: ChartProblems = {};
  const { spec, titleBad, monthsBad } = readDraft(draft);

  if (titleBad) {
    problems.title = BAD_TITLE;
  }

  if (monthsBad) {
    problems.months = BAD_MONTHS;
  }

  if (draft.merchant !== "" && !merchants.includes(draft.merchant)) {
    problems.merchant = BAD_MERCHANT;
  }

  if (adding && !titleBad && !monthsBad && !problems.merchant && spec) {
    const isDuplicate = charts.some((c) => sameChartSpec(c.spec, spec));
    if (isDuplicate) {
      problems.duplicate = DUPLICATE_CHART;
    }
  }

  return problems;
}
// FACTORY:END chart-problems
