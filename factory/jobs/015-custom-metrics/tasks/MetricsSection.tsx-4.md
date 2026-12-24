target: packages/web/src/MetricsSection.tsx
markers: metric-card, metric-suggestion, metrics-section

## Functions
```ts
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
The stubs are pasted above; you need little else. Write the bodies with the write_function tool right away. Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes, no dangerouslySetInnerHTML.
