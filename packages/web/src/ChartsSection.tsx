// The user's saved charts, which the user or the agent creates.
import { MAX_CHARTS, type ChartData } from "@finapp/shared/charts";
import type { OverviewChart, OverviewTransaction } from "@finapp/shared/overview";
import { formatCents } from "@finapp/shared/money";
import type { Account, Category, ChartSpec } from "@finapp/shared/schemas";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { Chart, SERIES_NAMES } from "./Chart.tsx";
import { draftOf, NEW_CHART } from "./chart-form.ts";
import { ChartForm } from "./ChartForm.tsx";
import { categoryLabel, formatMonth } from "./format.ts";

type Props = {
  charts: OverviewChart[];
  accounts: Account[];
  transactions: OverviewTransaction[];
  categories: Category[];
  saving: boolean;
  onChange: Change;
};

/**
 * The line under a chart's title: these parts joined with ", ", leaving out the ones that don't
 * apply:
 * - data.months: "<formatMonth(from)> to <formatMonth(to)>", or just "<formatMonth(from)>" when
 *   from equals to; nothing when data.months is null;
 * - spec.category: "Category: <categoryLabel(category)>";
 * - spec.merchant: "Merchant: <merchant>".
 */
export function chartNote({ spec, data }: OverviewChart): string {
  const parts: string[] = [];

  if (data.months !== null) {
    const { from, to } = data.months;
    parts.push(from === to ? formatMonth(from) : `${formatMonth(from)} to ${formatMonth(to)}`);
  }

  if (spec.category !== undefined && spec.category !== null) {
    parts.push(`Category: ${categoryLabel(spec.category)}`);
  }

  if (spec.merchant !== undefined && spec.merchant !== null) {
    parts.push(`Merchant: ${spec.merchant}`);
  }

  return parts.join(", ");
}

/**
 * A month chart's numbers:
 * <details><summary>Show the numbers</summary>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label={`Numbers for ${spec.title}`}>
 *       <thead>: <th scope="col">Month</th>, then <th scope="col" className="amount"> with
 *       SERIES_NAMES[value] for each of spec.show
 *       <tbody>: one row per data.points, in order: <th scope="row">{formatMonth(point.name ?? "")}
 *       </th>, then <td className="amount">{formatCents(cents)}</td> per value.
 */
export function ChartNumbers({ spec, data }: OverviewChart): ReactElement {
  return (
    <details>
      <summary>Show the numbers</summary>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label={`Numbers for ${spec.title}`}>
          <thead>
            <tr>
              <th scope="col">Month</th>
              {spec.show.map((value) => (
                <th key={value} scope="col" className="amount">
                  {SERIES_NAMES[value]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.points.map((point) => (
              <tr key={point.name ?? ""}>
                <th scope="row">{formatMonth(point.name ?? "")}</th>
                {spec.show.map((value, idx) => (
                  <td key={value} className="amount">
                    {formatCents(point.cents[idx] ?? 0)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * A category or merchant chart:
 * <div className="table-scroll" tabIndex={0}><table aria-label={spec.title}>
 *   <thead> <th scope="col">Category</th> or Merchant (by spec.groupBy),
 *     <th scope="col">Size</th>, <th scope="col" className="amount">Amount</th>
 *   <tbody> one row per data.points, then one for data.rest if it isn't null:
 *     <th scope="row"> the name: categoryLabel(name) for categories; for merchants the name,
 *       or "No merchant" for null; a null category is "Unlabeled"; the rest row is
 *       "All others (<rest.groups>)"
 *     <td><svg className="size-bar" aria-hidden="true" viewBox="0 0 100 8"
 *       preserveAspectRatio="none"><rect className={`series-${spec.show[0]}`} width={w}
 *       height={8} /></svg></td>, w = Math.abs(cents) / largest * 100, where largest is the
 *       largest Math.abs(cents) of all rows including rest, and w is 0 when largest is 0
 *     <td className="amount">{formatCents(cents)}</td>
 * A point's cents is point.cents[0]. Names are bank text: render only as React text. No style
 * attribute. Keys are unique whatever the names are: a named point's key is `name:${name}`, the
 * null point's is "none" and the rest row's is "rest" (no name can give a key without the
 * prefix).
 */
export function GroupTable({ spec, data }: OverviewChart): ReactElement {
  const headerLabel = spec.groupBy === "merchant" ? "Merchant" : "Category";

  // Compute all rows with their cents to find the largest absolute value
  const allRows: { name: string; cents: number; key: string }[] = data.points.map((point) => {
    let name: string;
    if (spec.groupBy === "category") {
      name = categoryLabel(point.name);
    } else {
      // merchant
      name = point.name ?? "No merchant";
    }
    const key = point.name ? `name:${point.name}` : "none";
    return { name, cents: point.cents[0] ?? 0, key };
  });

  if (data.rest !== null) {
    allRows.push({ name: `All others (${data.rest.groups})`, cents: data.rest.cents, key: "rest" });
  }

  const largest = allRows.reduce((max, row) => Math.max(max, Math.abs(row.cents)), 0);

  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label={spec.title}>
        <thead>
          <tr>
            <th scope="col">{headerLabel}</th>
            <th scope="col">Size</th>
            <th scope="col" className="amount">Amount</th>
          </tr>
        </thead>
        <tbody>
          {allRows.map((row) => {
            const w = largest === 0 ? 0 : Math.abs(row.cents) / largest * 100;
            return (
              <tr key={row.key}>
                <th scope="row">{row.name}</th>
                <td>
                  <svg className="size-bar" aria-hidden="true" viewBox="0 0 100 8" preserveAspectRatio="none">
                    <rect className={`series-${spec.show[0]}`} width={w} height={8} />
                  </svg>
                </td>
                <td className="amount">{formatCents(row.cents)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// FACTORY:BEGIN chart-body
/**
 * A chart's drawing and numbers, shared by saved charts and the preview, as a fragment:
 * if data.points is empty: <p>Nothing to show for this period.</p>
 * else, for spec.groupBy "month":
 *   <div className="table-scroll" tabIndex={0}><Chart title type show points /></div>,
 *   if spec.show has more than one value, <ul className="legend"> with one
 *     <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order,
 *   <ChartNumbers spec data />
 * else <GroupTable spec data />
 * (ChartNumbers and GroupTable take OverviewChart props; an id of "" is fine.)
 */
export function ChartBody({ spec, data }: { spec: ChartSpec; data: ChartData }): ReactElement {
  if (data.points.length === 0) {
    return <p>Nothing to show for this period.</p>;
  }

  if (spec.groupBy === "month") {
    return (
      <>
        <div className="table-scroll" tabIndex={0}>
          <Chart title={spec.title} type={spec.type} show={spec.show} points={data.points} />
        </div>
        {spec.show.length > 1 && (
          <ul className="legend">
            {spec.show.map((value) => (
              <li key={value} className={`series-${value}`}>
                {SERIES_NAMES[value]}
              </li>
            ))}
          </ul>
        )}
        <ChartNumbers id="" spec={spec} data={data} />
      </>
    );
  }

  return <GroupTable id="" spec={spec} data={data} />;
}
// FACTORY:END chart-body

// FACTORY:BEGIN chart-remove
/**
 * The Remove button of one chart and its confirmation. At first:
 * <button type="button" aria-label={`Remove chart ${title}`}>Remove</button>. A click (also while
 * saving) sends nothing: it shows, in place of the button,
 * <div className="bank-confirm" role="group" aria-label={`Remove chart ${title}?`}> with
 * <p>This deletes the chart. Your transactions stay.</p>, then <div className="bank-actions">
 * holding exactly <button type="button">Remove chart</button> (while `saving` it has
 * aria-disabled="true", never disabled, and a click does nothing and leaves the confirmation
 * open; otherwise it calls onRemove() once and closes the confirmation) and
 * <button type="button">Keep it</button> (closes it). No window.confirm.
 * Focus: opening focuses "Keep it"; "Keep it" returns focus to "Remove". Nothing takes focus on
 * first render. After "Remove chart", this component moves no focus (onRemove does).
 */
export function ChartRemove({
  title,
  saving,
  onRemove,
}: {
  title: string;
  saving: boolean;
  onRemove: () => void;
}): ReactElement {
  const [confirming, setConfirming] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  useEffect(() => {
    if (confirming && keepRef.current) {
      keepRef.current.focus();
    } else if (!confirming && returning.current && removeRef.current) {
      removeRef.current.focus();
      returning.current = false;
    }
  }, [confirming]);

  return (
    <>
      {confirming ? (
        <div className="bank-confirm" role="group" aria-label={`Remove chart ${title}?`}>
          <p>This deletes the chart. Your transactions stay.</p>
          <div className="bank-actions">
            <button
              type="button"
              aria-disabled={saving}
              onClick={() => {
                if (saving) return;
                onRemove();
                setConfirming(false);
              }}
            >
              Remove chart
            </button>
            <button
              type="button"
              ref={keepRef}
              onClick={() => {
                returning.current = true;
                setConfirming(false);
              }}
            >
              Keep it
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          ref={removeRef}
          aria-label={`Remove chart ${title}`}
          onClick={() => setConfirming(true)}
        >
          Remove
        </button>
      )}
    </>
  );
}
// FACTORY:END chart-remove

// FACTORY:BEGIN chart-figure
/**
 * <figure className="chart-card">. While not editing, in order:
 *   <figcaption><strong>{spec.title}</strong>
 *     <p className="note">{chartNote(chart)}</p>   (left out when the note is "")
 *   </figcaption>
 *   <ChartBody spec={chart.spec} data={chart.data} />
 *   <div className="chart-actions">
 *     <button type="button" aria-label={`Edit chart ${spec.title}`}>Edit</button>
 *     <ChartRemove title={spec.title} saving onRemove />
 *   </div>
 * onRemove calls onChange("/api/charts/remove", { chartId: chart.id }) and then onRemoved().
 * While editing, the figure holds only <ChartForm start={draftOf(chart.spec)} chartId={chart.id}
 * charts accounts transactions categories saving onChange onClose />. "Edit" starts editing;
 * onClose stops it, and focus then returns to the "Edit" button (a ref flag and a useEffect; no
 * focus on first render). "Edit" works while saving.
 */
export function ChartFigure({
  chart,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onRemoved,
}: Props & { chart: OverviewChart; onRemoved: () => void }): ReactElement {
  const [editing, setEditing] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);

  useEffect(() => {
    if (!editing && returning.current && editRef.current) {
      editRef.current.focus();
      returning.current = false;
    }
  }, [editing]);

  const handleRemove = () => {
    onChange("/api/charts/remove", { chartId: chart.id });
    onRemoved();
  };

  if (editing) {
    return (
      <figure className="chart-card">
        <ChartForm
          start={draftOf(chart.spec)}
          chartId={chart.id}
          charts={charts}
          accounts={accounts}
          transactions={transactions}
          categories={categories}
          saving={saving}
          onChange={onChange}
          onClose={() => {
            returning.current = true;
            setEditing(false);
          }}
        />
      </figure>
    );
  }

  const note = chartNote(chart);

  return (
    <figure className="chart-card">
      <figcaption>
        <strong>{chart.spec.title}</strong>
        {note !== "" && <p className="note">{note}</p>}
      </figcaption>
      <ChartBody spec={chart.spec} data={chart.data} />
      <div className="chart-actions">
        <button
          type="button"
          ref={editRef}
          aria-label={`Edit chart ${chart.spec.title}`}
          onClick={() => setEditing(true)}
        >
          Edit
        </button>
        <ChartRemove title={chart.spec.title} saving={saving} onRemove={handleRemove} />
      </div>
    </figure>
  );
}
// FACTORY:END chart-figure

// FACTORY:BEGIN charts-section
/**
 * <section aria-labelledby="charts-heading">
 *   <h2 id="charts-heading" tabIndex={-1}>Charts</h2>
 * then, under the heading:
 * - while the add form is open: <ChartForm start={NEW_CHART} (no chartId) charts accounts
 *   transactions categories saving onChange onClose />;
 * - else, with charts.length >= MAX_CHARTS:
 *   <p className="note">You have 20 charts, the most allowed. Remove one to add another.</p>
 *   (one string, with MAX_CHARTS for the 20);
 * - else <button type="button">Add a chart</button>, which opens the form.
 * Then, with no charts, <p className="note">No charts yet. Add one, or ask your agent, such as
 * "chart my dining spending by month".</p> (straight double quotes, one string), else one
 * <ChartFigure key={chart.id}> per chart, in order, with all the props and onRemoved, which
 * focuses the heading.
 * Closing the add form (onClose) returns focus to "Add a chart"; if that button is not there (the
 * limit was reached), to the heading. Use refs and a useEffect; no focus on first render. An open
 * add form stays open when the limit is reached by a live update.
 */
export function ChartsSection({ charts, accounts, transactions, categories, saving, onChange }: Props): ReactElement {
  const [addFormOpen, setAddFormOpen] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returningRef = useRef(false);

  useEffect(() => {
    if (!addFormOpen && returningRef.current) {
      if (addRef.current) {
        addRef.current.focus();
      } else if (headingRef.current) {
        headingRef.current.focus();
      }
      returningRef.current = false;
    }
  }, [addFormOpen]);

  const handleAdd = () => {
    setAddFormOpen(true);
  };

  const handleCloseAdd = () => {
    returningRef.current = true;
    setAddFormOpen(false);
  };

  const handleRemoved = () => {
    if (headingRef.current) {
      headingRef.current.focus();
    }
  };

  return (
    <section aria-labelledby="charts-heading">
      <h2 id="charts-heading" tabIndex={-1} ref={headingRef}>
        Charts
      </h2>
      {addFormOpen ? (
        <ChartForm
          start={NEW_CHART}
          charts={charts}
          accounts={accounts}
          transactions={transactions}
          categories={categories}
          saving={saving}
          onChange={onChange}
          onClose={handleCloseAdd}
        />
      ) : charts.length >= MAX_CHARTS ? (
        <p className="note">You have {MAX_CHARTS} charts, the most allowed. Remove one to add another.</p>
      ) : (
        <button
          type="button"
          ref={addRef}
          onClick={handleAdd}
        >
          Add a chart
        </button>
      )}
      {charts.length === 0 ? (
        <p className="note">No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".</p>
      ) : (
        charts.map((c) => (
          <ChartFigure
            key={c.id}
            chart={c}
            charts={charts}
            accounts={accounts}
            transactions={transactions}
            categories={categories}
            saving={saving}
            onChange={onChange}
            onRemoved={handleRemoved}
          />
        ))
      )}
    </section>
  );
}
// FACTORY:END charts-section
