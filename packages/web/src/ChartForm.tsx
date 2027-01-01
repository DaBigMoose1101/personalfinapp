// The form that adds or edits a chart, with a live preview computed in the browser. Titles and
// merchants are only ever React children or attribute values, never HTML.
import { CATEGORIES } from "@finapp/shared/categories";
import { allowedChartTypes, allowedShows, chartData, chartDataSet, sameChartSpec, showKey } from "@finapp/shared/charts";
import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
import type { Account, Category, ChartSpec } from "@finapp/shared/schemas";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactElement, type RefObject } from "react";
import type { Change } from "./changes.ts";
import {
  chartProblems,
  merchantOptions,
  readDraft,
  withGroupBy,
  type ChartDraft,
  type ChartProblems,
} from "./chart-form.ts";
import { SHOW_NAMES } from "./Chart.tsx";
import { ChartBody, chartNote } from "./ChartsSection.tsx";
import { categoryLabel } from "./format.ts";

/** Categories a chart can't be filtered by: moves between the user's own accounts. */
const NOT_CHARTED: readonly string[] = ["transfer", "card_payment", "loan_payment"];

// FACTORY:BEGIN chart-preview
/**
 * <div role="group" aria-label="Preview" className="chart-preview">, holding in order:
 * - <strong>: draft.title trimmed, or "Untitled chart" when that is empty;
 * - with spec = readDraft(draft).spec: when null,
 *   <p>Enter a number of months from 1 to 36 to see the preview.</p> and nothing more;
 * - otherwise data = chartData(chartDataSet(accounts, transactions), spec), computed in a
 *   useMemo, and `named` = { ...spec, title: "Preview" }: <p className="note">{chartNote({ id:
 *   "preview", spec: named, data })}</p> (left out when the note is ""), then
 *   <ChartBody spec={named} data={data} />.
 * Call the useMemo unconditionally (readDraft returns a new spec on every render, so depend on
 * draft, accounts and transactions). Makes no request.
 */
export function ChartPreview({
  draft,
  accounts,
  transactions,
}: {
  draft: ChartDraft;
  accounts: Account[];
  transactions: OverviewTransaction[];
}): ReactElement {
  const { spec } = readDraft(draft);
  const title = draft.title.trim() || "Untitled chart";

  const result = useMemo(() => {
    if (spec === null) return null;
    const data = chartData(chartDataSet(accounts, transactions), spec);
    const named: ChartSpec = { ...spec, title: "Preview" };
    const note = chartNote({ id: "preview", spec: named, data });
    return { data, named, note };
  }, [draft, accounts, transactions, spec]);

  if (spec === null || result === null) {
    return (
      <div role="group" aria-label="Preview" className="chart-preview">
        <strong>{title}</strong>
        <p>Enter a number of months from 1 to 36 to see the preview.</p>
      </div>
    );
  }

  const { data, named, note } = result;

  return (
    <div role="group" aria-label="Preview" className="chart-preview">
      <strong>{title}</strong>
      {note !== "" && <p className="note">{note}</p>}
      <ChartBody spec={named} data={data} />
    </div>
  );
}
// FACTORY:END chart-preview

// FACTORY:BEGIN chart-fields
/**
 * The form's controls and error lines, as a fragment. Each control is inside its <label>, the
 * label's text first, in this order (all controlled by `draft`; every change calls
 * onDraft(newDraft) with a new object):
 * 1. "Title": <input type="text" ref={titleRef}>.
 * 2. "Group by": <select> with month "Month", category "Category", merchant "Merchant"; a change
 *    calls onDraft(withGroupBy(draft, value)).
 * 3. "Type": <select> with one option per allowedChartTypes(draft.groupBy): bar "Bar", line
 *    "Line".
 * 4. "Show": <select value={showKey(draft.show)}> with one option per
 *    allowedShows(draft.groupBy): value showKey(show), text SHOW_NAMES[that key]. A change sets
 *    `show` to the allowedShows entry with that key.
 * 5. "Months": <input type="text" inputMode="numeric">.
 * 6. "Category": <select>: value "" "All", then CATEGORIES without NOT_CHARTED, then
 *    `categories` (the user's own), each option's text categoryLabel(name).
 * 7. "Merchant": <select>: value "" "All", then each of `merchants`; when draft.merchant is not ""
 *    and not in `merchants`, one more option with value draft.merchant and the text
 *    `${draft.merchant} (no transactions)` (one string).
 * After the controls, for each key set in `problems`, <p role="alert">{message}</p>. Those for
 * title, months and merchant have id `${id}-title`, `${id}-months` and `${id}-merchant`, and
 * their control then has aria-invalid="true" and aria-describedby that id (otherwise neither
 * attribute). The duplicate line belongs to no control.
 * Label text: keep the <label> holding only its words and its control, so the accessible name is
 * the label text.
 */
export function ChartFields({
  draft,
  problems,
  id,
  categories,
  merchants,
  titleRef,
  onDraft,
}: {
  draft: ChartDraft;
  problems: ChartProblems;
  id: string;
  categories: Category[];
  merchants: string[];
  titleRef: RefObject<HTMLInputElement | null>;
  onDraft: (draft: ChartDraft) => void;
}): ReactElement {
  const titleBad = problems.title !== undefined;
  const monthsBad = problems.months !== undefined;
  const merchantBad = problems.merchant !== undefined;

  const groupByOptions: { value: ChartSpec["groupBy"]; label: string }[] = [
    { value: "month", label: "Month" },
    { value: "category", label: "Category" },
    { value: "merchant", label: "Merchant" },
  ];

  const typeOptions = allowedChartTypes(draft.groupBy).map((t) => ({
    value: t,
    label: t.charAt(0).toUpperCase() + t.slice(1),
  }));

  const showOptions = allowedShows(draft.groupBy);

  const filteredCategories = CATEGORIES.filter((c) => !NOT_CHARTED.includes(c));

  return (
    <>
      <label>
        Title
        <input
          type="text"
          ref={titleRef}
          value={draft.title}
          onChange={(e) => onDraft({ ...draft, title: e.target.value })}
          aria-invalid={titleBad ? "true" : undefined}
          aria-describedby={titleBad ? `${id}-title` : undefined}
        />
      </label>
      <label>
        Group by
        <select
          value={draft.groupBy}
          onChange={(e) => onDraft(withGroupBy(draft, e.target.value as ChartSpec["groupBy"]))}
        >
          {groupByOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Type
        <select
          value={draft.type}
          onChange={(e) => onDraft({ ...draft, type: e.target.value as ChartSpec["type"] })}
        >
          {typeOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Show
        <select
          value={showKey(draft.show)}
          onChange={(e) => {
            const key = e.target.value;
            const show = showOptions.find((s) => showKey(s) === key);
            if (show) onDraft({ ...draft, show });
          }}
        >
          {showOptions.map((s) => (
            <option key={showKey(s)} value={showKey(s)}>
              {SHOW_NAMES[showKey(s)]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Months
        <input
          type="text"
          inputMode="numeric"
          value={draft.months}
          onChange={(e) => onDraft({ ...draft, months: e.target.value })}
          aria-invalid={monthsBad ? "true" : undefined}
          aria-describedby={monthsBad ? `${id}-months` : undefined}
        />
      </label>
      <label>
        Category
        <select
          value={draft.category}
          onChange={(e) => onDraft({ ...draft, category: e.target.value })}
        >
          <option value="">All</option>
          {filteredCategories.map((c) => (
            <option key={c} value={c}>
              {categoryLabel(c)}
            </option>
          ))}
          {categories.map((name) => (
            <option key={name} value={name}>
              {categoryLabel(name)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Merchant
        <select
          value={draft.merchant}
          onChange={(e) => onDraft({ ...draft, merchant: e.target.value })}
          aria-invalid={merchantBad ? "true" : undefined}
          aria-describedby={merchantBad ? `${id}-merchant` : undefined}
        >
          <option value="">All</option>
          {merchants.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
          {draft.merchant !== "" && !merchants.includes(draft.merchant) && (
            <option value={draft.merchant}>
              {draft.merchant} (no transactions)
            </option>
          )}
        </select>
      </label>
      {titleBad && <p role="alert" id={`${id}-title`}>{problems.title}</p>}
      {monthsBad && <p role="alert" id={`${id}-months`}>{problems.months}</p>}
      {merchantBad && <p role="alert" id={`${id}-merchant`}>{problems.merchant}</p>}
      {problems.duplicate !== undefined && <p role="alert">{problems.duplicate}</p>}
    </>
  );
}
// FACTORY:END chart-fields

export type ChartFormProps = {
  /** The values the form opens with. Only the first one given is used. */
  start: ChartDraft;
  /** The chart being edited; left out when adding. */
  chartId?: string;
  charts: OverviewChart[];
  accounts: Account[];
  transactions: OverviewTransaction[];
  categories: Category[];
  saving: boolean;
  onChange: Change;
  onClose: () => void;
};

// FACTORY:BEGIN chart-form
/**
 * A fragment of <form className="plan-form" noValidate aria-label={name}> and then
 * <ChartPreview draft accounts transactions />. name is "New chart" when chartId is undefined,
 * else `Edit chart ${the saved title}`: start.title as it was when the form opened.
 * State: the draft, starting as `start` (keep the first `start` too, in state; later `start`
 * props and live updates never change what is typed), and the problems, starting {}.
 * merchants = merchantOptions(transactions). The form holds <ChartFields> (id from useId();
 * titleRef) and then <button type="submit">Add chart</button> (editing: "Save chart") and
 * <button type="button">Cancel</button>, which calls onClose() and sends nothing. A change from
 * ChartFields sets the draft and clears the problems. The title input is focused once, when the
 * form opens.
 * While `saving`: the submit button has aria-disabled="true" (never disabled) and submitting (by
 * button or Enter) does nothing.
 * On submit (preventDefault), in this order:
 * 1. when saving: nothing;
 * 2. when editing and readDraft(draft).spec is sameChartSpec as readDraft(first start).spec:
 *    onClose(), nothing sent;
 * 3. problems = chartProblems(draft, charts, merchants, chartId === undefined); if it has any
 *    key, show them and send nothing;
 * 4. else clear the problems, remember the spec in a useRef, and call
 *    onChange("/api/charts/save", spec), or onChange("/api/charts/save", { ...spec, chartId })
 *    when editing (never a chartId key when adding).
 * A useEffect on [charts] calls onClose() only when a spec is remembered and `charts` holds it:
 * some chart is sameChartSpec as it (when editing, the chart with id chartId). So the form stays
 * open after a server error and after unrelated live updates.
 */
export function ChartForm({
  start,
  chartId,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onClose,
}: ChartFormProps): ReactElement {
  const [first] = useState(start);
  const [draft, setDraft] = useState(first);
  const [problems, setProblems] = useState<ChartProblems>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const savedSpec = useRef<ChartSpec | null>(null);
  const id = useId();

  const name = chartId === undefined ? "New chart" : `Edit chart ${first.title}`;
  const merchants = merchantOptions(transactions);

  // Focus title once on mount
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // Submit handler
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    // While saving: nothing
    if (saving) return;

    // When editing and spec unchanged: onClose(), nothing sent
    if (chartId !== undefined) {
      const currentSpec = readDraft(draft).spec;
      const originalSpec = readDraft(first).spec;
      if (
        currentSpec &&
        originalSpec &&
        sameChartSpec(currentSpec, originalSpec)
      ) {
        onClose();
        return;
      }
    }

    // Check problems
    const newProblems = chartProblems(
      draft,
      charts,
      merchants,
      chartId === undefined,
    );
    if (Object.keys(newProblems).length > 0) {
      setProblems(newProblems);
      return;
    }

    // Clear problems, remember spec, call onChange
    setProblems({});
    const { spec } = readDraft(draft);
    savedSpec.current = spec;

    if (chartId !== undefined && spec) {
      onChange("/api/charts/save", { ...spec, chartId });
    } else if (spec) {
      onChange("/api/charts/save", spec);
    }
  };

  // useEffect on [charts]: calls onClose() when spec is remembered and charts holds it
  useEffect(() => {
    const spec = savedSpec.current;
    if (!spec) return;

    const found = charts.some((c) => (chartId === undefined || c.id === chartId) && sameChartSpec(c.spec, spec));
    if (found) {
      onClose();
    }
  }, [charts]);

  return (
    <>
      <form
        className="plan-form"
        noValidate
        aria-label={name}
        onSubmit={handleSubmit}
      >
        <ChartFields
          draft={draft}
          problems={problems}
          id={id}
          categories={categories}
          merchants={merchants}
          titleRef={titleRef}
          onDraft={(newDraft) => {
            setDraft(newDraft);
            setProblems({});
          }}
        />
        <button type="submit" aria-disabled={saving ? "true" : undefined}>
          {chartId !== undefined ? "Save chart" : "Add chart"}
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </form>
      <ChartPreview draft={draft} accounts={accounts} transactions={transactions} />
    </>
  );
}
// FACTORY:END chart-form
