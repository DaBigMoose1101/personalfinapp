target: packages/web/src/ChartForm.tsx
markers: chart-preview, chart-fields

## Functions
```ts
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

  if (spec === null) {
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
          {categories.map((cat) => (
            <option key={cat.name} value={cat.name}>
              {categoryLabel(cat.name)}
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
```

## Failing output
ChartForm.tsx(66,11): error TS2339: Property 'data' does not exist on type '{...} | null'.
ChartForm.tsx(220,30): error TS2339: Property 'name' does not exist on type 'string'.
Test: Category options end in "" instead of "Kids"; React warns about missing keys in the select.

## Diagnosis and fixes
1. chart-preview: the guard must also narrow `result`: `if (spec === null || result === null)`.
2. chart-fields: `categories` is `Category[]` and Category is a string, not an object. Use `categories.map((name) => <option key={name} value={name}>{categoryLabel(name)}</option>)`.

## Context
Category = string (packages/shared/src/schemas.ts).

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-preview") and describe("chart-fields").

## Constraints
Change only what the fixes need. No new imports, no new module-level functions, no inline styles. No `any`. Keep thinking short.
