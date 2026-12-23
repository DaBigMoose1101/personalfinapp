target: packages/web/src/SpendingSection.tsx
markers: spending-section

## Functions (current code)
```ts
/**
 * Spending by category for one chosen month. `spending` is newest first. Returns null if it is
 * empty. Otherwise:
 * <section aria-labelledby="spending-heading">
 *   <h2 id="spending-heading">Spending by category</h2>
 *   <label className="month">Month <select value={month}> one <option value={month}> per item, in
 *     order, with the text formatMonth(month), followed by " (so far)" for the current month by
 *     the computer's local clock (new Date(), getFullYear and getMonth; not UTC), as in
 *     CashFlowSection
 *   <p className="total">Total: {total}</p>   (one string, for example "Total: $12.00")
 *   then, if the month has no groups, <p className="total">No spending this month.</p>, else
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Spending by category">
 *       <thead> row of <th scope="col">: Category, Share, Amount (the last two className "amount")
 *       <tbody> one <tr> per group (key: category ?? "unlabeled"): <th scope="row"> with
 *       categoryLabel(group.category ?? null), then <td className="amount"> share ?? "-" and
 *       <td className="amount"> amount
 * total and amount are already formatted strings; show them as they are.
 * The chosen month is state: at first the newest. It is kept when `spending` changes; if it is no
 * longer in the list, the newest is shown. That is derived while rendering
 * (spending.find(...) ?? spending[0]), never by setting state during render, and the select's
 * value is the shown month. Hooks come before the early return.
 */
export function SpendingSection({ spending }: { spending: MonthlySpending[] }): ReactElement | null {
  const [month, setMonth] = useState(() => spending[0]!.month);

  if (spending.length === 0) return null;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const selected = spending.find((s) => s.month === month) ?? spending[0]!;

  const isCurrentMonth = (m: string) => {
    const [year, mo] = m.split("-");
    return Number(year) === currentYear && Number(mo) - 1 === currentMonth;
  };

  return (
    <section aria-labelledby="spending-heading">
      <h2 id="spending-heading">Spending by category</h2>
      <label className="month">
        Month{" "}
        <select value={selected.month} onChange={(e) => setMonth(e.target.value)}>
          {spending.map((s) => (
            <option key={s.month} value={s.month}>
              {formatMonth(s.month)}{isCurrentMonth(s.month) ? " (so far)" : ""}
            </option>
          ))}
        </select>
      </label>
      <p className="total">Total: {selected.total}</p>
      {selected.groups.length === 0 ? (
        <p className="total">No spending this month.</p>
      ) : (
        <div className="table-scroll" tabIndex={0}>
          <table aria-label="Spending by category">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" className="amount">Share</th>
                <th scope="col" className="amount">Amount</th>
              </tr>
            </thead>
            <tbody>
              {selected.groups.map((group) => (
                <tr key={group.category ?? "unlabeled"}>
                  <th scope="row">{categoryLabel(group.category ?? null)}</th>
                  <td className="amount">{group.share ?? "-"}</td>
                  <td className="amount">{group.amount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
```

## Failure
TypeError: Cannot read properties of undefined (reading 'month') at `useState(() => spending[0]!.month)` when `spending` is empty.

## Diagnosis
The initial state reads the first item before the empty check.

## Fixes
1. `const [month, setMonth] = useState<string | null>(null);` (null means the newest). Keep `if (spending.length === 0) return null;` after it and the `selected` line as it is. Change nothing else.

## Context
None needed.

## Tests
packages/web/src/changes.test.tsx "is left out without months"

## Constraints
Use only the imports already in the file; keep the signature exactly.
