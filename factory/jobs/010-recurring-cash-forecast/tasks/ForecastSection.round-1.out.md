# patch ForecastSection.round-1

target: packages/web/src/ForecastSection.tsx
markers: forecast-details, recurring-table

## Turn 1 (tool_calls)

### Thinking

I need to fix two functions in `packages/web/src/ForecastSection.tsx`:

1. `forecast-details`: Add className="total" to the "Lowest point" <p> and the "You could run short of cash." <p>. Add className="date" to the date <th scope="row"> in both tables. Add className="name-cell" to the name <td> in the upcoming table.

2. `recurring-table`: Add className="name-cell" to the name <th scope="row">. Add className="date" to the Last and Next <td>s.

Let me write the corrected functions.

For `forecast-details`:
- The "Lowest point" <p> needs className="total"
- The "You could run short of cash." <p> needs className="total"
- The date <th scope="row"> in the forecast table needs className="date"
- The name <td> in the upcoming table needs className="name-cell"
- The date <th scope="row"> in the upcoming table needs className="date"

For `recurring-table`:
- The name <th scope="row"> needs className="name-cell"
- The Last <td> needs className="date"
- The Next <td> needs className="date"

Let me write both functions.

### Tool write_function

```
{"marker":"forecast-details","code":"/**\n * The inside of the forecast section when there is a forecast, as a fragment, in this order:\n * - <p className=\"note\">{`An estimate for the 90 days after ${formatDay(asOf)}.`}</p>\n * - <p>{`Lowest point: ${formatCents(lowest.balanceCents)} on ${formatDay(lowest.date)}.`}</p>  (one string)\n * - only if lowest.balanceCents < 0: <p>You could run short of cash.</p>\n * - <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Cash forecast\">: a <thead>\n *   row of <th scope=\"col\">: By, Money in, Bills, Other spending, Cash left (all but By have\n *   className=\"amount\"); a <tbody> with one <tr key={days}> per point: <th scope=\"row\">\n *   formatDay(date)</th>, then four <td className=\"amount\">: formatCents of inCents, billsCents,\n *   otherCents, balanceCents\n * - <h3>What this assumes</h3> and a <ul> with one <li> per assumption (never hidden or in <details>)\n * - <h3>Expected in the next 30 days</h3>, then, if upcoming is empty,\n *   <p>Nothing recurring is expected.</p>, else a <div className=\"table-scroll\" tabIndex={0}> with\n *   <table aria-label=\"Expected in the next 30 days\">: <th scope=\"col\"> Date, Name, Amount (Amount\n *   has className=\"amount\"); one <tr> per upcoming item, in order (key: its index):\n *   <th scope=\"row\">formatDay(date)</th>, <td>{name}</td>,\n *   <td className=\"amount\">signedAmount(direction, amountCents)}</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction ForecastDetails({ asOf, forecast }: { asOf: string; forecast: Forecast }): ReactElement {\n  const { lowest, points, upcoming, assumptions } = forecast;\n\n  return (\n    <>\n      <p className=\"note\">An estimate for the 90 days after {formatDay(asOf)}.</p>\n      <p className=\"total\">Lowest point: {formatCents(lowest.balanceCents)} on {formatDay(lowest.date)}.</p>\n      {lowest.balanceCents < 0 && <p className=\"total\">You could run short of cash.</p>}\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Cash forecast\">\n          <thead>\n            <tr>\n              <th scope=\"col\">By</th>\n              <th scope=\"col\" className=\"amount\">Money in</th>\n              <th scope=\"col\" className=\"amount\">Bills</th>\n              <th scope=\"col\" className=\"amount\">Other spending</th>\n              <th scope=\"col\" className=\"amount\">Cash left</th>\n            </tr>\n          </thead>\n          <tbody>\n            {points.map((p) => (\n              <tr key={p.days}>\n                <th scope=\"row\" className=\"date\">{formatDay(p.date)}</th>\n                <td className=\"amount\">{formatCents(p.inCents)}</td>\n                <td className=\"amount\">{formatCents(p.billsCents)}</td>\n                <td className=\"amount\">{formatCents(p.otherCents)}</td>\n                <td className=\"amount\">{formatCents(p.balanceCents)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n      <h3>What this assumes</h3>\n      <ul>\n        {assumptions.map((a) => (\n          <li key={a}>{a}</li>\n        ))}\n      </ul>\n      <h3>Expected in the next 30 days</h3>\n      {upcoming.length === 0 ? (\n        <p>Nothing recurring is expected.</p>\n      ) : (\n        <div className=\"table-scroll\" tabIndex={0}>\n          <table aria-label=\"Expected in the next 30 days\">\n            <thead>\n              <tr>\n                <th scope=\"col\">Date</th>\n                <th scope=\"col\">Name</th>\n                <th scope=\"col\" className=\"amount\">Amount</th>\n              </tr>\n            </thead>\n            <tbody>\n              {upcoming.map((item, idx) => (\n                <tr key={idx}>\n                  <th scope=\"row\" className=\"date\">{formatDay(item.date)}</th>\n                  <td className=\"name-cell\">{item.name}</td>\n                  <td className=\"amount\">{signedAmount(item.direction, 
```

→

```
OK: wrote 85 lines between the forecast-details markers; still to write: recurring-table
```

### Tool write_function

```
{"marker":"recurring-table","code":"/**\n * <section aria-labelledby=\"recurring-heading\">\n *   <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n *   <div className=\"table-scroll\" tabIndex={0}> with <table aria-label=\"Recurring income and bills\">:\n *   a <thead> row of <th scope=\"col\">: Name, Category, Repeats, Usual amount, Last, Next (Usual amount\n *   has className=\"amount\"); a <tbody> with one <tr> per item, in order (key: direction and name):\n *   <th scope=\"row\">{name}</th>, <td>categoryLabel(category)</td>, <td>REPEATS[every]</td>,\n *   <td className=\"amount\">signedAmount(...), preceded by \"about \" in the same string when `varies`\n *   (\"about $120.00\", \"about -$120.00\")</td>, <td>formatDay(lastDate)</td>, <td>formatDay(nextDate)</td>\n * Names are bank text: only ever React text. No inline styles.\n */\nfunction RecurringTable({ recurring }: { recurring: Recurring[] }): ReactElement {\n  return (\n    <section aria-labelledby=\"recurring-heading\">\n      <h2 id=\"recurring-heading\">Recurring income and bills</h2>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Recurring income and bills\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Name</th>\n              <th scope=\"col\">Category</th>\n              <th scope=\"col\">Repeats</th>\n              <th scope=\"col\" className=\"amount\">Usual amount</th>\n              <th scope=\"col\">Last</th>\n              <th scope=\"col\">Next</th>\n            </tr>\n          </thead>\n          <tbody>\n            {recurring.map((item) => (\n              <tr key={`${item.direction}-${item.name}`}>\n                <th scope=\"row\" className=\"name-cell\">{item.name}</th>\n                <td>{categoryLabel(item.category)}</td>\n                <td>{REPEATS[item.every]}</td>\n                <td className=\"amount\">\n                  {item.varies ? `about ` : \"\"}{signedAmount(item.direction, item.amountCents)}\n                </td>\n                <td className=\"date\">{formatDay(item.lastDate)}</td>\n                <td className=\"date\">{formatDay(item.nextDate)}</td>\n              </tr>\n            ))}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 46 lines between the recurring-table markers; all functions written
```

## Stopped: every marker written
