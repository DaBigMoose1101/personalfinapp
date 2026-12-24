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
Do NOT read any file: everything needed is here. Call write_function at once.

Top of the target file:
```ts
// The user's own metrics: a definition the app computes, added here or suggested by the agent.
import { cleanBankText } from "@finapp/shared/bank-text";
import { CATEGORIES } from "@finapp/shared/categories";
import { cleanMerchant } from "@finapp/shared/labels";
import { formatCents } from "@finapp/shared/money";
import { allowedGroupings, formatMetricValue, type MetricResult, type MetricValue } from "@finapp/shared/metrics";
import type { OverviewMetric, OverviewMetricProposal, OverviewTransaction } from "@finapp/shared/overview";
import type { Category, MetricSpec } from "@finapp/shared/schemas";
import { useEffect, useId, useState, type FormEvent, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { categoryLabel, formatMonth } from "./format.ts";

const BAD_NAME = "Enter a name of 1 to 60 characters, without long numbers.";
const BAD_MONTHS = "Enter a whole number from 1 to 36.";

type Saving = { saving: boolean; onChange: Change };
type FormProps = Saving & { metrics: OverviewMetric[]; categories: Category[]; transactions: OverviewTransaction[] };
type Props = FormProps & { proposals: OverviewMetricProposal[] };

```
From other modules:
```ts
cleanBankText(text: string): string            // a name is bad if cleanBankText(name) !== name
CATEGORIES: readonly string[]                  // built-ins, includes "transfer", "card_payment", "loan_payment"
cleanMerchant(merchant: string | null): string | null
allowedGroupings(operation, of): ("none"|"month"|"category"|"merchant")[]
categoryLabel(category: string | null): string
// OverviewMetric = { id: string; spec: MetricSpec; result }  ; OverviewTransaction has merchant: string | null
// MetricSpec = { name; operation: "sum"|"average"|"count"|"ratio"|"change"; of: "in"|"out"|"net"; ratioTo?: "in"|"out"; groupBy: "none"|"month"|"category"|"merchant"; months: number; fullMonths: boolean; category?: string; merchant?: string }
```
Error markup pattern: <label>Name<input aria-invalid={bad ? "true" : undefined} aria-describedby={bad ? id : undefined} /></label>{bad && <p role="alert" id={id}>{BAD_NAME}</p>}  (the <p> is outside the label, so the label text stays exact).

## Tests
packages/web/src/metrics.test.tsx: 'the form'.

## Constraints
Replace only the throwing bodies; keep signatures and doc comments. No new top-level functions, no new imports (those needed are already at the top of the file). Integer cents, never -0, inputs never changed, plain < sorting (no localeCompare). No style attributes. Use React state for every control (controlled inputs).
