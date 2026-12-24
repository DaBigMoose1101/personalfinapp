// Every change to metrics and their suggestions, and the two readers. The changes run through the
// one queue (enqueue); expected failures throw ChangeError with nothing written.
import { randomUUID } from "node:crypto";
import type { AddMetricInput, ProposeMetricInput } from "@finapp/shared/agent-inputs";
import { CATEGORIES } from "@finapp/shared/categories";
import { cleanMerchant } from "@finapp/shared/labels";
import { formatMetricValue, MAX_METRICS, metricResult, type MetricResult } from "@finapp/shared/metrics";
import type { Overview } from "@finapp/shared/overview";
import type { DataSet } from "@finapp/shared/reports";
import type { MetricSpec } from "@finapp/shared/schemas";
import { ChangeError, NO_CATEGORY, NO_MATCH, NO_PROPOSAL } from "./labeling.ts";
import { readDataSet } from "./overview.ts";
import { enqueue } from "./queue.ts";
import {
  CATEGORIES_FILE,
  deleteMetric,
  deleteProposal,
  listMetricIds,
  listMetrics,
  listProposals,
  readDataFile,
  writeMetric,
  writeProposal,
} from "./storage.ts";

const WAITING = "waiting for the user's approval";
export const METRIC_EXISTS = "That metric already exists.";
export const NAME_TAKEN = "You already have a metric with that name.";
export const TOO_MANY_METRICS = `There are already ${MAX_METRICS} metrics, counting suggestions, which is the most allowed.`;
export const NO_METRIC = "That metric no longer exists.";

export type MetricReportValue = { value: string | null; percent: string | null };
export type MetricReportRow = MetricReportValue & { group: string | null; untrusted?: { merchant: string | null } };
export type MetricReportEntry = {
  operation: MetricSpec["operation"];
  of: MetricSpec["of"];
  ratioTo: "in" | "out" | null;
  groupBy: MetricSpec["groupBy"];
  months: number;
  fullMonths: boolean;
  category: string | null;
  covers: MetricResult["months"];
  comparedWith: MetricResult["previousMonths"];
  rows: MetricReportRow[];
  rest: (MetricReportValue & { groups: number }) | null;
  untrusted: { name: string; merchant: string | null };
};
/** What get_metrics returns. */
export type MetricsReport = { metrics: MetricReportEntry[]; waiting: MetricReportEntry[] };

// FACTORY:BEGIN same-metric-spec
/**
 * Whether two definitions are identical: the same name, operation, of, ratioTo, groupBy, months,
 * fullMonths, category and merchant (a missing optional field equals an undefined one). Key order
 * does not matter.
 */
export function sameMetricSpec(a: MetricSpec, b: MetricSpec): boolean {
  throw new Error("not implemented");
}
// FACTORY:END same-metric-spec

// FACTORY:BEGIN sort-metrics
/**
 * A new array sorted by spec.name, then id, both ascending with plain < (not localeCompare).
 * Does not change its input.
 */
export function sortMetrics<T extends { id: string; spec: MetricSpec }>(items: readonly T[]): T[] {
  throw new Error("not implemented");
}
// FACTORY:END sort-metrics

// FACTORY:BEGIN check-metric-filters
/**
 * The two shared checks of a new definition, in this order, each throwing ChangeError 400 and
 * writing nothing:
 * 1. spec.category given and neither in CATEGORIES nor in the stored CATEGORIES_FILE: NO_CATEGORY;
 * 2. spec.merchant given and no transaction of readDataSet(dir) has
 *    cleanMerchant(merchant) === spec.merchant: NO_MATCH.
 */
async function checkMetricFilters(dir: string, spec: MetricSpec): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END check-metric-filters

// FACTORY:BEGIN check-metric-limit
/**
 * Throws ChangeError(400, TOO_MANY_METRICS) when `name` is in neither list and the distinct names
 * of `saved` and `waiting` together already number MAX_METRICS or more. Else returns.
 */
function checkMetricLimit(saved: string[], waiting: string[], name: string): void {
  throw new Error("not implemented");
}
// FACTORY:END check-metric-limit

// FACTORY:BEGIN propose-metric
/**
 * Saves a suggested metric, inside enqueue. The input is already validated and is the definition.
 * Never writes under metrics/. In this order:
 * - checkMetricFilters(dir, input);
 * - a saved metric (listMetrics) is sameMetricSpec: ChangeError 400 METRIC_EXISTS;
 * - a waiting metric proposal (listProposals, kind "metric") has a sameMetricSpec definition:
 *   resolve with its id, writing nothing;
 * - checkMetricLimit(saved names, waiting metric proposal names, input.name);
 * - else write { kind: "metric", metric: input } under randomUUID() with writeProposal, and only
 *   then delete every other waiting metric proposal with that name.
 * Resolves to { status: WAITING, proposalId }.
 */
export function proposeMetric(dir: string, input: ProposeMetricInput): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
  throw new Error("not implemented");
}
// FACTORY:END propose-metric

// FACTORY:BEGIN add-metric
/**
 * Saves a metric the user typed, inside enqueue. In this order:
 * - checkMetricFilters(dir, input);
 * - a saved metric has that name: ChangeError 400 NAME_TAKEN;
 * - checkMetricLimit(saved names, waiting metric proposal names, input.name);
 * - write it with writeMetric under randomUUID().
 * A waiting suggestion with that name stays.
 */
export function addMetric(dir: string, input: AddMetricInput): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END add-metric

// FACTORY:BEGIN approve-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" (never build a path from
 * the id before that); not there: ChangeError 404 NO_PROPOSAL. Else write the proposal's definition
 * with writeMetric over the first metric of listMetrics(dir) with the same name, else under
 * randomUUID(); then delete the proposal.
 */
export function approveMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END approve-metric

// FACTORY:BEGIN reject-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" and deletes that
 * proposal. Any other id (unknown, "../rules", another kind's): ChangeError 404 NO_PROPOSAL,
 * touching no file.
 */
export function rejectMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END reject-metric

// FACTORY:BEGIN remove-metric
/**
 * Inside enqueue: `id` not in listMetricIds(dir) (whatever its form, such as "../rules"):
 * ChangeError 404 NO_METRIC, touching nothing. Else deleteMetric.
 */
export function removeMetric(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END remove-metric

// FACTORY:BEGIN read-metrics
/**
 * The two metric lists of an Overview, from listMetrics(dir) and listProposals(dir) (kind
 * "metric"). `data` holds effective labels. metrics: { id, spec, result: metricResult(data, spec) };
 * metricProposals: { id, spec: proposal.metric, result, replaces: whether a saved metric has that
 * name }. Both in sortMetrics order. Exactly those keys. Writes nothing; storage errors pass
 * through.
 */
export async function readMetrics(dir: string, data: DataSet): Promise<Pick<Overview, "metrics" | "metricProposals">> {
  throw new Error("not implemented");
}
// FACTORY:END read-metrics

// FACTORY:BEGIN metric-report-entry
/**
 * One metric as get_metrics shows it, with exactly the keys of MetricReportEntry: the
 * definition's fields (missing ratioTo, category and merchant are null), covers = result.months,
 * comparedWith = result.previousMonths, and untrusted: { name: spec.name, merchant: spec.merchant
 * or null }. The name and merchant appear nowhere else.
 * A row is { group: row.name, value, percent }; when spec.groupBy is "merchant" it is instead
 * { group: null, value, percent, untrusted: { merchant: row.name } }. rest is null or
 * { groups, value, percent }. value is formatMetricValue(result.unit, value) and percent is
 * formatMetricValue("percent", percent); each stays null when the number is null.
 */
export function metricReportEntry(spec: MetricSpec, result: MetricResult): MetricReportEntry {
  throw new Error("not implemented");
}
// FACTORY:END metric-report-entry

// FACTORY:BEGIN metrics-report
/**
 * What get_metrics returns. Read-only (no enqueue): readMetrics(dir, await readDataSet(dir));
 * { metrics: the saved ones, waiting: the suggestions }, each mapped with metricReportEntry, in
 * the same order. No ids. Storage errors pass through.
 */
export async function metricsReport(dir: string): Promise<MetricsReport> {
  throw new Error("not implemented");
}
// FACTORY:END metrics-report
