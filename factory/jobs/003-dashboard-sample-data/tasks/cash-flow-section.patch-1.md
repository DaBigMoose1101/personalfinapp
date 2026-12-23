target: packages/web/src/CashFlowSection.tsx
markers: cash-flow-section

## Current code
```ts
/**
 * Money in and out per month, one row per item of `cashFlow`, in the given order:
 * <section aria-labelledby="cash-flow-heading">
 *   <h2 id="cash-flow-heading">Money in and out</h2>
 *   <p className="note">Moves between your own accounts, including card and loan payments, aren't counted. Interest is.</p>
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
              const [yearStr, monthStr] = item.month.split("-");
              const itemYear = parseInt(yearStr, 10);
              const itemMonth = parseInt(monthStr, 10) - 1;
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
```

## Output (tsc)
```
Argument of type 'string | undefined' is not assignable to parameter of type 'string'.  (parseInt(yearStr, 10), parseInt(monthStr, 10))
```
## Diagnosis
noUncheckedIndexedAccess: destructured split() parts may be undefined.
## Fix
1. Replace the split and both parseInt lines with `const itemYear = Number(item.month.slice(0, 4));` and `const itemMonth = Number(item.month.slice(5, 7)) - 1;`. Change nothing else.

## Context
Imports are at the top of the file.

## Tests
packages/web/src/App.test.tsx

## Constraints
TypeScript, noUncheckedIndexedAccess on. No new imports or functions; keep signature and doc comment. No `any`.
