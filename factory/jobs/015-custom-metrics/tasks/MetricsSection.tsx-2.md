target: packages/web/src/MetricsSection.tsx
markers: metric-form

## Functions
```ts
// FACTORY:BEGIN metric-form
/**
 * A closed <details><summary>Add a metric</summary> holding
 * <form className="plan-form" noValidate>. Each control is inside its own <label> whose text is the
 * accessible name. In order:
 * - "Name": text input, starts "".
 * - "Calculate": select; options sum "Total", average "Average per month", count "Number of
 *   transactions", ratio "Share", change "Change". Starts "sum".
 * - "Of": select; in "Money in", out "Money out", net "Net". Starts "out".
 * - "As a share of": select, only when Calculate is "ratio"; in "All money in", out "All money out".
 *   Starts "in".
 * - "Group by": select offering only allowedGroupings(operation, of); none "Nothing", month "Month",
 *   category "Category", merchant "Merchant". Starts "none". When a change of Calculate or Of makes
 *   the chosen grouping not allowed, the state goes back to "none" (it stays "none" if they are
 *   changed back).
 * - "Category": select; value "" "All", then CATEGORIES except transfer, card_payment and
 *   loan_payment, then `categories` (the user's own), each with categoryLabel as text. Starts "".
 * - "Merchant": select; value "" "All", then the distinct non-null cleanMerchant(tx.merchant) of
 *   `transactions`, sorted with plain sort(), without "__proto__". Starts "".
 * - "Months": <input type="text" inputMode="numeric">, starts "3".
 * - "Only full months": checkbox, starts checked.
 * - <button type="submit">Add metric</button>
 * Submit (preventDefault). While `saving` do nothing at all (the button has aria-disabled="true",
 * never disabled). name = typed name trimmed; it is bad if empty, longer than 60, or
 * cleanBankText(name) !== name. Months (trimmed) is bad unless it is digits only and from 1 to 36.
 * Each bad field shows <p role="alert" id={...}> with BAD_NAME or BAD_MONTHS (ids from useId), and
 * its input gets aria-invalid="true" and aria-describedby that id; then nothing is sent. Errors are
 * recomputed on each submit. When valid:
 *   onChange("/api/metrics/add", { name, operation, of, ratioTo, groupBy, months: <number>,
 *     fullMonths, category, merchant })
 * with ratioTo only for "ratio", and category and merchant only when not "" (leave the keys out).
 * The form keeps its values after submit, server errors and live updates. It resets to the starting
 * values once `metrics` gains a saved metric whose spec.name is the submitted name: at submit,
 * remember the name only if no metric had it then; a useEffect on [metrics] resets and forgets it
 * when one appears.
 */
function MetricForm({ metrics, categories, transactions, saving, onChange }: FormProps): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END metric-form
```

## Context
Imports, constants and prop types are at the top of packages/web/src/MetricsSection.tsx. categoryLabel, formatMonth: packages/web/src/format.ts. formatCents: packages/shared/src/money.ts. formatMetricValue, allowedGroupings, MetricResult: packages/shared/src/metrics.ts. OverviewMetric and OverviewMetricProposal: packages/shared/src/overview.ts. packages/web/src/ChartsSection.tsx shows the same patterns (saving, aria-disabled, group table). cleanBankText: packages/shared/src/bank-text.ts. CATEGORIES: packages/shared/src/categories.ts. cleanMerchant: packages/shared/src/labels.ts. packages/web/src/DebtPayoffSection.tsx (TermsForm) shows the form error pattern.

## Tests
packages/web/src/metrics.test.tsx: 'the form'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes. Use React state for every control (controlled inputs).
