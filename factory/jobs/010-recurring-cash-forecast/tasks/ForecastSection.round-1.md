target: packages/web/src/ForecastSection.tsx
markers: forecast-details, recurring-table

## Functions (current code)

```ts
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
      <p>Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>
      {lowest.balanceCents < 0 && <p>You could run short of cash.</p>}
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
                <th scope="row">{formatDay(p.date)}</th>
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
                  <th scope="row">{formatDay(item.date)}</th>
                  <td>{item.name}</td>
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
                <th scope="row">{item.name}</th>
                <td>{categoryLabel(item.category)}</td>
                <td>{REPEATS[item.every]}</td>
                <td className="amount">
                  {item.varies ? `about ` : ""}{signedAmount(item.direction, item.amountCents)}
                </td>
                <td>{formatDay(item.lastDate)}</td>
                <td>{formatDay(item.nextDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
// FACTORY:END recurring-table
```

## Output and diagnosis

Test "marks the key figure, the warning, dates and names for styling" fails: the class names are missing.

## Fixes

1. forecast-details: the "Lowest point" <p> and the "You could run short of cash." <p> get className="total".
2. forecast-details: the date <th scope="row"> in both tables gets className="date"; the name <td> in the upcoming table gets className="name-cell".
3. recurring-table: the name <th scope="row"> gets className="name-cell"; the Last and Next <td>s get className="date".
4. The test reads the full sentence of a <p> with getByText, so keep each sentence as it is now.

## Context

The classes exist in styles.css.
Do NOT read any file; everything needed is here, so write the functions directly.

## Tests

packages/web/src/forecast.test.tsx

## Constraints

Keep the doc comments. No new imports, top-level functions or constants. Change only what the fixes say.
