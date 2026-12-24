// The recurring income and bills, and the cash forecast built on them.
import type { Cadence, CashForecast, Direction, Forecast, Recurring } from "@finapp/shared/forecast";
import { formatCents } from "@finapp/shared/money";
import type { ReactElement } from "react";
import { categoryLabel, formatDay } from "./format.ts";

const REPEATS: Record<Cadence, string> = {
  week: "Every week",
  "two-weeks": "Every 2 weeks",
  "half-month": "Twice a month",
  month: "Every month",
};

const UNAVAILABLE = {
  "no-cash-account": "Add a checking or savings account to see a forecast.",
  "short-history": "A forecast needs at least 30 days of transactions.",
};

// FACTORY:BEGIN signed-amount
/**
 * An amount as shown in the lists: formatCents(amountCents) for "in", and with a minus sign for
 * "out" (12000 gives "-$120.00"). amountCents is positive.
 */
function signedAmount(direction: Direction, amountCents: number): string {
  if (direction === "in") {
    return formatCents(amountCents);
  }
  return formatCents(-amountCents);
}
// FACTORY:END signed-amount

// FACTORY:BEGIN forecast-details
/**
 * The inside of the forecast section when there is a forecast, as a fragment, in this order:
 * - <p className="note">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>
 * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)
 * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>
 * - <div className="table-scroll" tabIndex={0}> with <table aria-label="Cash forecast">: a <thead>
 *   row of <th scope="col">: By, Money in, Bills, Other spending, Cash left (all but By have
 *   className="amount"); a <tbody> with one <tr key={days}> per point: <th scope="row">
 *   formatDay(date)</th>, then four <td className="amount">: formatCents of inCents, billsCents,
 *   otherCents, balanceCents
 * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)
 * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,
 *   <p>Nothing recurring is expected.</p>, else a <div className="table-scroll" tabIndex={0}> with
 *   <table aria-label="Expected in the next 30 days">: <th scope="col"> Date, Name, Amount (Amount
 *   has className="amount"); one <tr> per upcoming item, in order (key: its index):
 *   <th scope="row">formatDay(date)</th>, <td>{name}</td>,
 *   <td className="amount">signedAmount(direction, amountCents)</td>
 * Names are bank text: only ever React text. No inline styles.
 */
function ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {
  const { lowest, points, upcoming, assumptions } = forecast;

  return (
    <>
      <p className="note">An estimate for the 90 days after {formatDay(asOf)}.</p>
      <p className="total">Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>
      {lowest.balanceCents < 0 && <p className="total">You could run short of cash.</p>}
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Cash forecast">
          <thead>
            <tr>
              <th scope="col">By</th>
              <th scope="col" className="amount">Money in</th>
              <th scope="col" className="amount">Bills</th>
              <th scope="col" className="amount">Other spending</th>
              <th scope="col" className="amount">Cash left</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.days}>
                <th scope="row" className="date">{formatDay(p.date)}</th>
                <td className="amount">{formatCents(p.inCents)}</td>
                <td className="amount">{formatCents(p.billsCents)}</td>
                <td className="amount">{formatCents(p.otherCents)}</td>
                <td className="amount">{formatCents(p.balanceCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>What this assumes</h3>
      <ul>
        {assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      <h3>Expected in the next 30 days</h3>
      {upcoming.length === 0 ? (
        <p>Nothing recurring is expected.</p>
      ) : (
        <div className="table-scroll" tabIndex={0}>
          <table aria-label="Expected in the next 30 days">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Name</th>
                <th scope="col" className="amount">Amount</th>
              </tr>
            </thead>
            <tbody>
              {upcoming.map((item, idx) => (
                <tr key={idx}>
                  <th scope="row" className="date">{formatDay(item.date)}</th>
                  <td className="name-cell">{item.name}</td>
                  <td className="amount">{signedAmount(item.direction, item.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
// FACTORY:END forecast-details

// FACTORY:BEGIN recurring-table
/**
 * <section aria-labelledby="recurring-heading">
 *   <h2 id="recurring-heading">Recurring income and bills</h2>
 *   <div className="table-scroll" tabIndex={0}> with <table aria-label="Recurring income and bills">:
 *   a <thead> row of <th scope="col">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount
 *   has className="amount"); a <tbody> with one <tr> per item, in order (key: direction and name):
 *   <th scope="row">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,
 *   <td className="amount">signedAmount(...), preceded by "about " in the same string when `varies`
 *   ("about $120.00", "about -$120.00")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>
 * Names are bank text: only ever React text. No inline styles.
 */
function RecurringTable({ recurring }: { recurring: Recurring[] }): ReactElement {
  return (
    <section aria-labelledby="recurring-heading">
      <h2 id="recurring-heading">Recurring income and bills</h2>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Recurring income and bills">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Category</th>
              <th scope="col">Repeats</th>
              <th scope="col" className="amount">Usual amount</th>
              <th scope="col">Last</th>
              <th scope="col">Next</th>
            </tr>
          </thead>
          <tbody>
            {recurring.map((item) => (
              <tr key={`${item.direction}-${item.name}`}>
                <th scope="row" className="name-cell">{item.name}</th>
                <td>{categoryLabel(item.category)}</td>
                <td>{REPEATS[item.every]}</td>
                <td className="amount">
                  {item.varies ? `about ` : ""}{signedAmount(item.direction, item.amountCents)}
                </td>
                <td className="date">{formatDay(item.lastDate)}</td>
                <td className="date">{formatDay(item.nextDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
// FACTORY:END recurring-table

// FACTORY:BEGIN forecast-section
/**
 * A fragment of:
 * 1. <section aria-labelledby="forecast-heading"> with <h2 id="forecast-heading">Cash forecast</h2>
 *    and then: if forecast.forecast and forecast.asOf are not null,
 *    <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />; else
 *    <p>{UNAVAILABLE[forecast.unavailable ?? "short-history"]}</p>.
 * 2. only if forecast.recurring is not empty: <RecurringTable recurring={forecast.recurring} />
 */
export function ForecastSection({ forecast }: { forecast: CashForecast }): ReactElement {
  return (
    <>
      <section aria-labelledby="forecast-heading">
        <h2 id="forecast-heading">Cash forecast</h2>
        {forecast.forecast && forecast.asOf ? (
          <ForecastDetails asOf={forecast.asOf} forecast={forecast.forecast} />
        ) : (
          <p>{UNAVAILABLE[forecast.unavailable ?? "short-history"]}</p>
        )}
      </section>
      {forecast.recurring.length > 0 && <RecurringTable recurring={forecast.recurring} />}
    </>
  );
}
// FACTORY:END forecast-section
