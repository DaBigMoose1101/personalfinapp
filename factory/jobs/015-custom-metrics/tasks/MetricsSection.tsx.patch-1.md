target: packages/web/src/MetricsSection.tsx
markers: metric-form

## Functions (current code)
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
  const [name, setName] = useState("");
  const [operation, setOperation] = useState<"sum" | "average" | "count" | "ratio" | "change">("sum");
  const [of, setOf] = useState<"in" | "out" | "net">("out");
  const [ratioTo, setRatioTo] = useState<"in" | "out">("in");
  const [groupBy, setGroupBy] = useState<"none" | "month" | "category" | "merchant">("none");
  const [category, setCategory] = useState("");
  const [merchant, setMerchant] = useState("");
  const [months, setMonths] = useState("3");
  const [fullMonths, setFullMonths] = useState(true);
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  const nameId = useId();
  const monthsId = useId();

  // When Calculate or Of changes, reset groupBy if the current value is no longer allowed
  const allowed = allowedGroupings(operation, of);
  if (!allowed.includes(groupBy)) {
    setGroupBy("none");
  }

  // Compute distinct merchants once
  const merchants = Array.from(
    new Set(
      transactions
        .map((t) => cleanMerchant(t.merchant))
        .filter((m): m is string => m != null)
    )
  ).sort();

  // Compute allowed built-in categories (excluding transfer, card_payment, loan_payment)
  const allowedCategories = CATEGORIES.filter(
    (c) => c !== "transfer" && c !== "card_payment" && c !== "loan_payment"
  );

  // Reset when a metric with the submitted name appears
  useEffect(() => {
    if (submittedName && metrics.some((m) => m.spec.name === submittedName)) {
      setName("");
      setOperation("sum");
      setOf("out");
      setRatioTo("in");
      setGroupBy("none");
      setCategory("");
      setMerchant("");
      setMonths("3");
      setFullMonths(true);
      setSubmittedName(null);
    }
  }, [metrics, submittedName]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    const trimmedMonths = months.trim();

    const nameBad =
      trimmedName === "" ||
      trimmedName.length > 60 ||
      cleanBankText(trimmedName) !== trimmedName;
    const monthsNum = parseInt(trimmedMonths, 10);
    const monthsBad =
      trimmedMonths === "" ||
      !/^\d+$/.test(trimmedMonths) ||
      monthsNum < 1 ||
      monthsNum > 36;

    if (nameBad || monthsBad) {
      return;
    }

    const payload: MetricSpec = {
      name: trimmedName,
      operation,
      of,
      groupBy,
      months: monthsNum,
      fullMonths,
    };

    if (operation === "ratio") {
      payload.ratioTo = ratioTo;
    }

    if (category) {
      payload.category = category;
    }

    if (merchant) {
      payload.merchant = merchant;
    }

    // Remember the name only if no metric already has it
    if (!metrics.some((m) => m.spec.name === trimmedName)) {
      setSubmittedName(trimmedName);
    }

    onChange("/api/metrics/add", payload);
  };

  return (
    <details>
      <summary>Add a metric</summary>
      <form className="plan-form" noValidate onSubmit={handleSubmit}>
        <label>
          Name
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={nameBad ? "true" : undefined}
            aria-describedby={nameBad ? nameId : undefined}
          />
        </label>
        {nameBad && <p role="alert" id={nameId}>{BAD_NAME}</p>}

        <label>
          Calculate
          <select
            value={operation}
            onChange={(e) => setOperation(e.target.value as typeof operation)}
          >
            <option value="sum">Total</option>
            <option value="average">Average per month</option>
            <option value="count">Number of transactions</option>
            <option value="ratio">Share</option>
            <option value="change">Change</option>
          </select>
        </label>

        <label>
          Of
          <select
            value={of}
            onChange={(e) => setOf(e.target.value as typeof of)}
          >
            <option value="in">Money in</option>
            <option value="out">Money out</option>
            <option value="net">Net</option>
          </select>
        </label>

        {operation === "ratio" && (
          <label>
            As a share of
            <select
              value={ratioTo}
              onChange={(e) => setRatioTo(e.target.value as typeof ratioTo)}
            >
              <option value="in">All money in</option>
              <option value="out">All money out</option>
            </select>
          </label>
        )}

        <label>
          Group by
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as typeof groupBy)}
          >
            <option value="none">Nothing</option>
            <option value="month">Month</option>
            <option value="category">Category</option>
            <option value="merchant">Merchant</option>
          </select>
        </label>

        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="">All</option>
            {allowedCategories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c.id)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Merchant
          <select
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
          >
            <option value="">All</option>
            {merchants.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        <label>
          Months
          <input
            type="text"
            inputMode="numeric"
            value={months}
            onChange={(e) => setMonths(e.target.value)}
            aria-invalid={monthsBad ? "true" : undefined}
            aria-describedby={monthsBad ? monthsId : undefined}
          />
        </label>
        {monthsBad && <p role="alert" id={monthsId}>{BAD_MONTHS}</p>}

        <label>
          Only full months
          <input
            type="checkbox"
            checked={fullMonths}
            onChange={(e) => setFullMonths(e.target.checked)}
          />
        </label>

        <button
          type="submit"
          aria-disabled={saving ? "true" : undefined}
        >
          Add metric
        </button>
      </form>
    </details>
  );
}
// FACTORY:END metric-form
```

## Output
```
MetricsSection.tsx: error TS2304: Cannot find name 'nameBad' / 'monthsBad' (in the JSX).
MetricsSection.tsx: error TS2339: Property 'id' does not exist on type 'string' (categories.map).
Every test that renders the form fails.
```

## Diagnosis and fixes
1. nameBad and monthsBad are declared inside handleSubmit but used in the JSX. Keep them as state: const [nameBad, setNameBad] = useState(false); and the same for monthsBad; in handleSubmit compute local booleans and set both states on every submit, then return if either is bad.
2. categories is string[] (names): render <option key={c} value={c}>{categoryLabel(c)}</option>.
3. The Group by select must offer only the groupings in `allowed`: render allowed.map with labels none "Nothing", month "Month", category "Category", merchant "Merchant".
4. Leave "__proto__" out of merchants.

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
