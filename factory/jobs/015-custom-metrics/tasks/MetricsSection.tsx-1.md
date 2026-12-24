target: packages/web/src/MetricsSection.tsx
markers: metric-summary, metric-value-text, metric-result-view, metric-card, metric-suggestion, metrics-section

## Functions
```ts
// FACTORY:BEGIN metric-summary
/**
 * The whole definition in one sentence, without a final period, made of these parts in order:
 * 1. by operation: "Total <X>", "Average <X> per month", "Number of transactions with <X>",
 *    "<X> as a share of all money in" (or "out", from ratioTo; X starts with a capital: "Money out
 *    as a share of all money in"), "Change in <X>". X is "money in", "money out" or "net money" for
 *    of "in", "out", "net"; for operation "count" of "net" it is "money in or out".
 * 2. " in <categoryLabel(category)>" if category is given, then " at <merchant>" if given.
 * 3. ", by month", ", by category" or ", by merchant" (nothing for "none").
 * 4. ", over the newest <n> full months"; for months 1, ", over the newest full month". Without
 *    "full " when fullMonths is false ("newest 3 months", "newest month").
 * 5. only for "change": ", compared with the <n> months before"; for months 1, ", compared with
 *    the month before".
 * Example: "Total money out in Dining at Bistro, by month, over the newest 3 full months".
 */
export function metricSummary(spec: MetricSpec): string {
  throw new Error("not implemented");
}
// FACTORY:END metric-summary

// FACTORY:BEGIN metric-value-text
/**
 * One result as text. value null: "Not available". For operation other than "change":
 * formatMetricValue(unit, value). For "change" (unit "cents"): "+$50.00 (+25.0%)" or
 * "-$50.00 (-20.0%)": the amount is formatCents(value) with "+" before it when value > 0; then, if
 * percent is not null, " (" + formatMetricValue("percent", percent) with "+" before it when
 * percent > 0 + ")". A value of 0 has no sign: "$0.00 (0.0%)".
 */
function metricValueText(spec: MetricSpec, unit: MetricResult["unit"], result: MetricValue): string {
  throw new Error("not implemented");
}
// FACTORY:END metric-value-text

// FACTORY:BEGIN metric-result-view
/**
 * A result.
 * - result.months null: <p>Not enough data yet.</p> and nothing else.
 * - else first <p className="note"> with the months covered: formatMonth(from) + " to " +
 *   formatMonth(to), or just formatMonth(from) when from equals to. Then:
 *   - spec.groupBy "none": <p className="metric-value">{metricValueText(spec, result.unit, rows[0])}</p>
 *   - else, with no rows and no rest: <p>Nothing to show for this period.</p>
 *   - else <div className="table-scroll" tabIndex={0}><table aria-label={spec.name}> with a thead row
 *     <th scope="col">Month|Category|Merchant</th> (by groupBy) and <th scope="col"
 *     className="amount">Value</th>; a tbody row per result.rows, then one for result.rest if not
 *     null: <th scope="row">name</th><td className="amount">metricValueText(...)</td>. Names:
 *     month rows formatMonth(name); category rows categoryLabel(name) (null gives "Unlabeled");
 *     merchant rows the name, or "No merchant" for null; the rest row "All others (<rest.groups>)".
 *     Keys are unique whatever the names are: `name:${name}`, "none" for null, "rest" for rest.
 * Names are bank text: only ever React text. No style attribute.
 */
function MetricResultView({ spec, result }: { spec: MetricSpec; result: MetricResult }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END metric-result-view

// FACTORY:BEGIN metric-card
/**
 * <figure className="chart-card">
 *   <figcaption><strong>{spec.name}</strong><p className="note">{metricSummary(spec)}</p></figcaption>
 *   <MetricResultView spec result />
 *   <button type="button" aria-label={`Remove metric ${spec.name}`}>Remove</button>
 * </figure>
 * The button calls onChange("/api/metrics/remove", { id }). While `saving` it has
 * aria-disabled="true" (never the disabled attribute) and clicks do nothing.
 */
function MetricCard({ metric, saving, onChange }: Saving & { metric: OverviewMetric }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END metric-card

// FACTORY:BEGIN metric-suggestion
/**
 * The preview of a suggestion: the same figure, figcaption and MetricResultView as MetricCard,
 * then <p className="note">Replaces your current metric with this name.</p> only when
 * proposal.replaces, then <button type="button" aria-label={`Approve metric ${name}`}>Approve</button>
 * and <button type="button" aria-label={`Reject metric ${name}`}>Reject</button>. They call
 * onChange("/api/metrics/approve", { id }) and onChange("/api/metrics/reject", { id }). While
 * `saving` both have aria-disabled="true" (never disabled) and clicks do nothing.
 */
function MetricSuggestion({ proposal, saving, onChange }: Saving & { proposal: OverviewMetricProposal }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END metric-suggestion

// FACTORY:BEGIN metrics-section
/**
 * A fragment of:
 * <section aria-labelledby="metrics-heading">
 *   <h2 id="metrics-heading">Your metrics</h2>
 *   with no metrics: <p className="note">No metrics yet. Add one below, or ask your agent for one,
 *   such as "track the share of my income I save".</p> (straight double quotes, one string), else one
 *   <MetricCard key={id}> per metric, in order;
 *   then <MetricForm ...>
 * </section>
 * and, only when there are proposals:
 * <section aria-labelledby="suggested-metrics-heading">
 *   <h2 id="suggested-metrics-heading">Suggested metrics</h2>
 *   one <MetricSuggestion key={id}> per proposal, in order
 * </section>
 */
export function MetricsSection({ metrics, proposals, categories, transactions, saving, onChange }: Props): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END metrics-section
```

## Context
Imports, constants and prop types are at the top of packages/web/src/MetricsSection.tsx. categoryLabel, formatMonth: packages/web/src/format.ts. formatCents: packages/shared/src/money.ts. formatMetricValue, allowedGroupings, MetricResult: packages/shared/src/metrics.ts. OverviewMetric and OverviewMetricProposal: packages/shared/src/overview.ts. packages/web/src/ChartsSection.tsx shows the same patterns (saving, aria-disabled, group table). MetricForm in the same file is written separately; just render it with its props.

## Tests
packages/web/src/metrics.test.tsx: 'metricSummary', 'the list', 'suggestions'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes, no dangerouslySetInnerHTML.
