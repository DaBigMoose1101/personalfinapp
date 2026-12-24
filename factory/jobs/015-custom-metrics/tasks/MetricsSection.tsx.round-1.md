target: packages/web/src/MetricsSection.tsx
markers: metric-result-view

## Functions (current code)
```ts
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
  if (result.months === null) {
    return <p>Not enough data yet.</p>;
  }

  const { from, to } = result.months;
  const monthsText = from === to ? formatMonth(from) : `${formatMonth(from)} to ${formatMonth(to)}`;

  if (spec.groupBy === "none") {
    return (
      <>
        <p className="note">{monthsText}</p>
        <p className="metric-value">{metricValueText(spec, result.unit, result.rows[0]!)}</p>
      </>
    );
  }

  // For grouped metrics
  const hasRows = result.rows.length > 0;
  const hasRest = result.rest !== null;

  if (!hasRows && !hasRest) {
    return <p className="note">{monthsText}<p>Nothing to show for this period.</p></p>;
  }

  // Determine the header label based on groupBy
  const headerLabel = spec.groupBy === "month" ? "Month" : spec.groupBy === "category" ? "Category" : "Merchant";

  // Helper to get the display name for a row
  const getRowName = (name: string | null): string => {
    if (spec.groupBy === "month") {
      return formatMonth(name!);
    }
    if (spec.groupBy === "category") {
      return categoryLabel(name);
    }
    // merchant
    return name ?? "No merchant";
  };

  // Helper to get the key for a row
  const getRowKey = (name: string | null): string => {
    if (name === null) return "none";
    return `name:${name}`;
  };

  return (
    <>
      <p className="note">{monthsText}</p>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label={spec.name}>
          <thead>
            <tr>
              <th scope="col">{headerLabel}</th>
              <th scope="col" className="amount">Value</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <tr key={getRowKey(row.name)}>
                <th scope="row">{getRowName(row.name)}</th>
                <td className="amount">{metricValueText(spec, result.unit, row)}</td>
              </tr>
            ))}
            {result.rest !== null && (
              <tr key="rest">
                <th scope="row">All others ({result.rest.groups})</th>
                <td className="amount">{metricValueText(spec, result.unit, result.rest)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
// FACTORY:END metric-result-view
```

## Output
```
x says when a grouped metric has nothing to show, in its own paragraph (the figure has a <p> nested in a <p>)
```

## Diagnosis and fixes
In the branch with no rows and no rest, a <p> is nested inside a <p>.
1. Return two siblings instead: <><p className="note">{monthsText}</p><p>Nothing to show for this period.</p></>
2. Change nothing else.

## Context
Imports, constants and prop types are at the top of packages/web/src/MetricsSection.tsx. categoryLabel, formatMonth: packages/web/src/format.ts. formatCents: packages/shared/src/money.ts. formatMetricValue, allowedGroupings, MetricResult: packages/shared/src/metrics.ts. OverviewMetric and OverviewMetricProposal: packages/shared/src/overview.ts. packages/web/src/ChartsSection.tsx shows the same patterns (saving, aria-disabled, group table). MetricForm in the same file is written separately; just render it with its props.

## Tests
packages/web/src/metrics.test.tsx: 'metricSummary', 'the list', 'suggestions'.

## Constraints
The stubs are pasted above; you need little else. Write the bodies with the write_function tool right away. Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes, no dangerouslySetInnerHTML.
