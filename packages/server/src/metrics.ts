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
  return (
    a.name === b.name &&
    a.operation === b.operation &&
    a.of === b.of &&
    a.ratioTo === b.ratioTo &&
    a.groupBy === b.groupBy &&
    a.months === b.months &&
    a.fullMonths === b.fullMonths &&
    a.category === b.category &&
    a.merchant === b.merchant
  );
}
// FACTORY:END same-metric-spec

// FACTORY:BEGIN sort-metrics
/**
 * A new array sorted by spec.name, then id, both ascending with plain < (not localeCompare).
 * Does not change its input.
 */
export function sortMetrics<T extends { id: string; spec: MetricSpec }>(items: readonly T[]): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    if (a.spec.name < b.spec.name) return -1;
    if (a.spec.name > b.spec.name) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });
  return copy;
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
  if (spec.category !== undefined) {
    const customCategories = await readDataFile(dir, CATEGORIES_FILE);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
    if (!allCategories.includes(spec.category)) {
      throw new ChangeError(400, NO_CATEGORY);
    }
  }

  if (spec.merchant !== undefined) {
    const data = await readDataSet(dir);
    const hasMatch = data.transactions.some(
      (tx) => cleanMerchant(tx.merchant) === spec.merchant
    );
    if (!hasMatch) {
      throw new ChangeError(400, NO_MATCH);
    }
  }
}
// FACTORY:END check-metric-filters

// FACTORY:BEGIN check-metric-limit
/**
 * Throws ChangeError(400, TOO_MANY_METRICS) when `name` is in neither list and the distinct names
 * of `saved` and `waiting` together already number MAX_METRICS or more. Else returns.
 */
function checkMetricLimit(saved: string[], waiting: string[], name: string): void {
  if (saved.includes(name) || waiting.includes(name)) {
    return;
  }
  const distinctNames = new Set([...saved, ...waiting]);
  if (distinctNames.size >= MAX_METRICS) {
    throw new ChangeError(400, TOO_MANY_METRICS);
  }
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
  return enqueue(async () => {
    // 1. Check filters
    await checkMetricFilters(dir, input);

    // 2. Check if a saved metric has the same spec
    const savedMetrics = await listMetrics(dir);
    if (savedMetrics.some((m) => sameMetricSpec(m.spec, input))) {
      throw new ChangeError(400, METRIC_EXISTS);
    }

    // 3. Check if a waiting metric proposal has the same spec
    const proposals = await listProposals(dir);
    const metricProposals = proposals.flatMap(({ id, proposal }) =>
      proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
    );
    const matchingProposal = metricProposals.find(
      (p) => sameMetricSpec(p.metric, input)
    );
    if (matchingProposal) {
      return { status: WAITING, proposalId: matchingProposal.id };
    }

    // 4. Check limit
    const waitingNames = metricProposals.map((p) => p.metric.name);
    const savedNames = savedMetrics.map((m) => m.spec.name);
    checkMetricLimit(savedNames, waitingNames, input.name);

    // 5. Write the new proposal
    const proposalId = randomUUID();
    await writeProposal(dir, proposalId, { kind: "metric", metric: input });

    // 6. Delete other waiting metric proposals with the same name
    for (const p of metricProposals) {
      if (p.metric.name === input.name && p.id !== proposalId) {
        await deleteProposal(dir, p.id);
      }
    }

    return { status: WAITING, proposalId };
  });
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
  return enqueue(async () => {
    // 1. Check filters
    await checkMetricFilters(dir, input);

    // 2. Check if a saved metric has that name
    const savedMetrics = await listMetrics(dir);
    if (savedMetrics.some((m) => m.spec.name === input.name)) {
      throw new ChangeError(400, NAME_TAKEN);
    }

    // 3. Check limit
    const proposals = await listProposals(dir);
    const metricProposals = proposals.flatMap(({ id, proposal }) =>
      proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
    );
    const waitingNames = metricProposals.map((p) => p.metric.name);
    const savedNames = savedMetrics.map((m) => m.spec.name);
    checkMetricLimit(savedNames, waitingNames, input.name);

    // 4. Write the metric
    await writeMetric(dir, randomUUID(), input);
  });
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
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
      proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
    );
    const found = proposalMetrics.find((m) => m.id === id);

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const savedMetrics = await listMetrics(dir);
    const existing = savedMetrics.find((m) => m.spec.name === found.metric.name);
    const metricId = existing ? existing.id : randomUUID();
    await writeMetric(dir, metricId, found.metric);

    await deleteProposal(dir, id);
  });
}
// FACTORY:END approve-metric

// FACTORY:BEGIN reject-metric
/**
 * Inside enqueue: finds `id` among listProposals(dir) with kind "metric" and deletes that
 * proposal. Any other id (unknown, "../rules", another kind's): ChangeError 404 NO_PROPOSAL,
 * touching no file.
 */
export function rejectMetric(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listProposals(dir);
    const found = proposals.find(
      (p) => p.id === id && p.proposal.kind === "metric",
    );

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    await deleteProposal(dir, id);
  });
}
// FACTORY:END reject-metric

// FACTORY:BEGIN remove-metric
/**
 * Inside enqueue: `id` not in listMetricIds(dir) (whatever its form, such as "../rules"):
 * ChangeError 404 NO_METRIC, touching nothing. Else deleteMetric.
 */
export function removeMetric(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const metricIds = await listMetricIds(dir);
    if (!metricIds.includes(id)) {
      throw new ChangeError(404, NO_METRIC);
    }

    await deleteMetric(dir, id);
  });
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
  const savedMetrics = await listMetrics(dir);
  const proposals = await listProposals(dir);
  const proposalMetrics = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "metric" ? [{ id, metric: proposal.metric }] : []
  );

  const savedNames = new Set(savedMetrics.map((m) => m.spec.name));

  const metrics = sortMetrics(
    savedMetrics.map((m) => ({
      id: m.id,
      spec: m.spec,
      result: metricResult(data, m.spec),
    })),
  );

  const metricProposalsWithReplaces = sortMetrics(
    proposalMetrics.map((p) => ({
      id: p.id,
      spec: p.metric,
      result: metricResult(data, p.metric),
      replaces: savedNames.has(p.metric.name),
    })),
  );

  return { metrics, metricProposals: metricProposalsWithReplaces };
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
  const rows = result.rows.map((row) => {
    if (spec.groupBy === "merchant") {
      return {
        group: null,
        value: row.value !== null ? formatMetricValue(result.unit, row.value) : null,
        percent: row.percent !== null ? formatMetricValue("percent", row.percent) : null,
        untrusted: { merchant: row.name },
      };
    }
    return {
      group: row.name,
      value: row.value !== null ? formatMetricValue(result.unit, row.value) : null,
      percent: row.percent !== null ? formatMetricValue("percent", row.percent) : null,
    };
  });

  const rest =
    result.rest !== null
      ? {
          groups: result.rest.groups,
          value: result.rest.value !== null ? formatMetricValue(result.unit, result.rest.value) : null,
          percent: result.rest.percent !== null ? formatMetricValue("percent", result.rest.percent) : null,
        }
      : null;

  return {
    operation: spec.operation,
    of: spec.of,
    ratioTo: spec.ratioTo ?? null,
    groupBy: spec.groupBy,
    months: spec.months,
    fullMonths: spec.fullMonths,
    category: spec.category ?? null,
    covers: result.months,
    comparedWith: result.previousMonths,
    rows,
    rest,
    untrusted: { name: spec.name, merchant: spec.merchant ?? null },
  };
}
// FACTORY:END metric-report-entry

// FACTORY:BEGIN metrics-report
/**
 * What get_metrics returns. Read-only (no enqueue): readMetrics(dir, await readDataSet(dir));
 * { metrics: the saved ones, waiting: the suggestions }, each mapped with metricReportEntry, in
 * the same order. No ids. Storage errors pass through.
 */
export async function metricsReport(dir: string): Promise<MetricsReport> {
  const data = await readDataSet(dir);
  const { metrics, metricProposals } = await readMetrics(dir, data);

  return {
    metrics: metrics.map((m) => metricReportEntry(m.spec, m.result)),
    waiting: metricProposals.map((p) => metricReportEntry(p.spec, p.result)),
  };
}
// FACTORY:END metrics-report
