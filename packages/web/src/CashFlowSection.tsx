import type { MonthlyCashFlow } from "@finapp/shared/cash-flow";
import { allowedShows, showKey, shownCents, type ChartPoint } from "@finapp/shared/charts";
import { formatCents } from "@finapp/shared/money";
import type { ChartSpec } from "@finapp/shared/schemas";
import { useState, type ReactElement } from "react";
import { Chart, SERIES_NAMES, SHOW_NAMES } from "./Chart.tsx";
import { formatMonth } from "./format.ts";

// FACTORY:BEGIN cash-flow-points
/**
 * The chart's points from `cashFlow` (newest month first, as given): the newest `months` entries
 * (all of them when `months` is null or there are fewer), returned oldest first, each
 * { name: month, cents: shownCents(show, inCents, outCents) }. Does not change `cashFlow`.
 */
export function cashFlowPoints(
  cashFlow: MonthlyCashFlow[],
  months: number | null,
  show: ChartSpec["show"],
): ChartPoint[] {
  const slice = months === null ? cashFlow : cashFlow.slice(0, months);
  const oldestFirst = [...slice].reverse();
  return oldestFirst.map((item) => ({
    name: item.month,
    cents: shownCents(show, item.inCents, item.outCents),
  }));
}
// FACTORY:END cash-flow-points

// FACTORY:BEGIN cash-flow-chart
/**
 * The adjustable chart, as a fragment. `cashFlow` is not empty. In order:
 * - <div className="chart-controls"> with
 *   <label>Period <select>: values "3" "Newest 3 months", "6" "Newest 6 months", "12"
 *     "Newest 12 months", "24" "Newest 24 months", "all" "All months"; starts at "12";
 *   <label>Show <select>: one option per allowedShows("month"), value showKey(show), text
 *     SHOW_NAMES[key]; starts at "in,out";
 * - points = cashFlowPoints(cashFlow, months (null for "all"), show);
 * - <p className="note">: "January 2026 to March 2026" (formatMonth of the first and last
 *   point's name), or just "March 2026" for one month (one string);
 * - <div className="table-scroll" tabIndex={0}><Chart title="Chart of money in and out"
 *   type="bar" show points /></div>;
 * - only when show has more than one value, <ul className="legend"> with one
 *   <li className={`series-${value}`}>{SERIES_NAMES[value]}</li> per value, in order.
 * The two choices are this component's state. No inline styles.
 */
export function CashFlowChart({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
  const [period, setPeriod] = useState("12");
  const [show, setShow] = useState<ChartSpec["show"]>(["in", "out"]);

  const months = period === "all" ? null : Number(period);
  const points = cashFlowPoints(cashFlow, months, show);

  const periodOptions = [
    { value: "3", label: "Newest 3 months" },
    { value: "6", label: "Newest 6 months" },
    { value: "12", label: "Newest 12 months" },
    { value: "24", label: "Newest 24 months" },
    { value: "all", label: "All months" },
  ];

  const showOptions = allowedShows("month").map((s) => ({
    value: showKey(s),
    text: SHOW_NAMES[showKey(s)],
  }));

  let noteText: string;
  if (points.length === 1) {
    noteText = formatMonth(points[0]!.name!);
  } else {
    noteText = `${formatMonth(points[0]!.name!)} to ${formatMonth(points[points.length - 1]!.name!)}`;
  }

  return (
    <>
      <div className="chart-controls">
        <label>
          Period{" "}
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periodOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Show{" "}
          <select
            value={showKey(show)}
            onChange={(e) => {
              const key = e.target.value;
              const found = allowedShows("month").find((s) => showKey(s) === key);
              if (found) setShow(found);
            }}
          >
            {showOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="note">{noteText}</p>
      <div className="table-scroll" tabIndex={0}>
        <Chart title="Chart of money in and out" type="bar" show={show} points={points} />
      </div>
      {show.length > 1 && (
        <ul className="legend">
          {show.map((value) => (
            <li key={value} className={`series-${value}`}>
              {SERIES_NAMES[value]}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
// FACTORY:END cash-flow-chart

/**
 * Money in and out per month, one row per item of `cashFlow`, in the given order:
 * <section aria-labelledby="cash-flow-heading">
 *   <h2 id="cash-flow-heading">Money in and out</h2>
 *   <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
 *   <CashFlowChart cashFlow> (only when cashFlow is not empty)
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Money in and out">
 *       a <thead> row of <th scope="col">: Month, In, Out, Net (the last three className "amount")
 *       a <tbody> with one <tr> per month (key: month): <th scope="row">, then three
 *       <td className="amount"> with formatCents of inCents, outCents and netCents
 * The row header is formatMonth(month), followed by " (so far)" when `month` is the current
 * month by the computer's local clock (new Date(), getFullYear and getMonth; not UTC).
 * No inline styles.
 */
export function CashFlowSection({ cashFlow }: { cashFlow: MonthlyCashFlow[] }): ReactElement {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  return (
    <section aria-labelledby="cash-flow-heading">
      <h2 id="cash-flow-heading">Money in and out</h2>
      <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
      {cashFlow.length > 0 && <CashFlowChart cashFlow={cashFlow} />}
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Money in and out">
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" className="amount">In</th>
              <th scope="col" className="amount">Out</th>
              <th scope="col" className="amount">Net</th>
            </tr>
          </thead>
          <tbody>
            {cashFlow.map((item) => {
              const itemYear = Number(item.month.slice(0, 4));
              const itemMonth = Number(item.month.slice(5, 7)) - 1;
              const isCurrentMonth = itemYear === currentYear && itemMonth === currentMonth;

              return (
                <tr key={item.month}>
                  <th scope="row">
                    {formatMonth(item.month)}{isCurrentMonth ? " (so far)" : ""}
                  </th>
                  <td className="amount">{formatCents(item.inCents)}</td>
                  <td className="amount">{formatCents(item.outCents)}</td>
                  <td className="amount">{formatCents(item.netCents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
