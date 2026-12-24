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
  const { operation, of, ratioTo, groupBy, months, fullMonths, category, merchant } = spec;

  // Part 1: operation + money descriptor
  let x: string;
  let prefix: string = "";
  switch (operation) {
    case "sum":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      prefix = "Total";
      break;
    case "average":
      x = of === "in" ? "money in per month" : of === "out" ? "money out per month" : "net money per month";
      prefix = "Average";
      break;
    case "count":
      x = of === "net" ? "money in or out" : of === "in" ? "money in" : "money out";
      prefix = "Number of transactions with";
      break;
    case "ratio":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      prefix = "";
      break;
    case "change":
      x = of === "in" ? "money in" : of === "out" ? "money out" : "net money";
      prefix = "Change in";
      break;
    default:
      throw new Error("unknown operation");
  }

  let parts: string[] = [];
  if (operation === "ratio") {
    const shareOf = ratioTo === "in" ? "all money in" : "all money out";
    parts.push(`${x.charAt(0).toUpperCase() + x.slice(1)} as a share of ${shareOf}`);
  } else {
    parts.push(`${prefix} ${x}`);
  }

  // Part 2: category and merchant
  if (category !== undefined) {
    parts.push(` in ${categoryLabel(category)}`);
  }
  if (merchant !== undefined) {
    parts.push(` at ${merchant}`);
  }

  // Part 3: groupBy
  if (groupBy !== "none") {
    parts.push(`, by ${groupBy}`);
  }

  // Part 4: months
  const monthText = months === 1 ? "month" : "months";
  const fullText = fullMonths ? " full" : "";
  if (months === 1) {
    parts.push(`, over the newest${fullText} ${monthText}`);
  } else {
    parts.push(`, over the newest ${months}${fullText} ${monthText}`);
  }

  // Part 5: change comparison
  if (operation === "change") {
    if (months === 1) {
      parts.push(", compared with the month before");
    } else {
      parts.push(`, compared with the ${months} months before`);
    }
  }

  return parts.join("");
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
  if (result.value === null) {
    return "Not available";
  }

  if (spec.operation !== "change") {
    return formatMetricValue(unit, result.value);
  }

  // "change" operation
  let amountStr = formatCents(result.value);
  if (result.value > 0) {
    amountStr = "+" + amountStr;
  }

  if (result.percent === null) {
    return amountStr;
  }

  let percentStr = formatMetricValue("percent", result.percent);
  if (result.percent > 0) {
    percentStr = "+" + percentStr;
  }

  return `${amountStr} (${percentStr})`;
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
    return <><p className="note">{monthsText}</p><p>Nothing to show for this period.</p></>;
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
  const remove = () => {
    if (saving) return;
    onChange("/api/metrics/remove", { id: metric.id });
  };

  return (
    <figure className="chart-card">
      <figcaption>
        <strong>{metric.spec.name}</strong>
        <p className="note">{metricSummary(metric.spec)}</p>
      </figcaption>
      <MetricResultView spec={metric.spec} result={metric.result} />
      <button
        type="button"
        aria-label={`Remove metric ${metric.spec.name}`}
        aria-disabled={saving ? "true" : undefined}
        onClick={remove}
      >
        Remove
      </button>
    </figure>
  );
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
  const approve = () => {
    if (saving) return;
    onChange("/api/metrics/approve", { id: proposal.id });
  };

  const reject = () => {
    if (saving) return;
    onChange("/api/metrics/reject", { id: proposal.id });
  };

  return (
    <figure className="chart-card">
      <figcaption>
        <strong>{proposal.spec.name}</strong>
        <p className="note">{metricSummary(proposal.spec)}</p>
      </figcaption>
      <MetricResultView spec={proposal.spec} result={proposal.result} />
      {proposal.replaces && (
        <p className="note">Replaces your current metric with this name.</p>
      )}
      <button
        type="button"
        aria-label={`Approve metric ${proposal.spec.name}`}
        aria-disabled={saving ? "true" : undefined}
        onClick={approve}
      >
        Approve
      </button>
      <button
        type="button"
        aria-label={`Reject metric ${proposal.spec.name}`}
        aria-disabled={saving ? "true" : undefined}
        onClick={reject}
      >
        Reject
      </button>
    </figure>
  );
}
// FACTORY:END metric-suggestion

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

  const [nameBad, setNameBad] = useState(false);
  const [monthsBad, setMonthsBad] = useState(false);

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
  )
    .sort()
    .filter((m) => m !== "__proto__");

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

    const nameBadLocal =
      trimmedName === "" ||
      trimmedName.length > 60 ||
      cleanBankText(trimmedName) !== trimmedName;
    const monthsNum = parseInt(trimmedMonths, 10);
    const monthsBadLocal =
      trimmedMonths === "" ||
      !/^\d+$/.test(trimmedMonths) ||
      monthsNum < 1 ||
      monthsNum > 36;

    setNameBad(nameBadLocal);
    setMonthsBad(monthsBadLocal);

    if (nameBadLocal || monthsBadLocal) {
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
            {allowed.map((g) => (
              <option key={g} value={g}>
                {g === "none" ? "Nothing" : g === "month" ? "Month" : g === "category" ? "Category" : "Merchant"}
              </option>
            ))}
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
              <option key={c} value={c}>
                {categoryLabel(c)}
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
  return (
    <>
      <section aria-labelledby="metrics-heading">
        <h2 id="metrics-heading">Your metrics</h2>
        {metrics.length === 0 ? (
          <p className="note">No metrics yet. Add one below, or ask your agent for one, such as "track the share of my income I save".</p>
        ) : (
          metrics.map((m) => (
            <MetricCard key={m.id} metric={m} saving={saving} onChange={onChange} />
          ))
        )}
        <MetricForm metrics={metrics} categories={categories} transactions={transactions} saving={saving} onChange={onChange} />
      </section>
      {proposals.length > 0 && (
        <section aria-labelledby="suggested-metrics-heading">
          <h2 id="suggested-metrics-heading">Suggested metrics</h2>
          {proposals.map((p) => (
            <MetricSuggestion key={p.id} proposal={p} saving={saving} onChange={onChange} />
          ))}
        </section>
      )}
    </>
  );
}
// FACTORY:END metrics-section
