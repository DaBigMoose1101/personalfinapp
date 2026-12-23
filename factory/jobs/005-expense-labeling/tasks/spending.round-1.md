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
  if (spending.length === 0) return null;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  const [month, setMonth] = useState(() => spending[0]!.month);

  // If the current month is no longer in the list, reset to newest
  if (!spending.some((s) => s.month === month)) {
    setMonth(spending[0]!.month);
  }

  const selected = spending.find((s) => s.month === month)!;

  const isCurrentMonth = (m: string) => {
    const [year, mo] = m.split("-");
    return Number(year) === currentYear && Number(mo) - 1 === currentMonth;
  };

  return (
    <section aria-labelledby="spending-heading">
      <h2 id="spending-heading">Spending by category</h2>
      <label className="month">
        Month{" "}
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {spending.map((s) => (
            <option key={s.month} value={s.month}>
              {formatMonth(s.month)}{isCurrentMonth(s.month) ? " (so far)" : ""}
            </option>
          ))}
        </select>
      </label>
      <p>Total: {selected.total}</p>
      {selected.groups.length === 0 ? (
        <p>No spending this month.</p>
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
"Cannot read properties of undefined (reading 'total')" when the chosen month leaves the list; also the total has no className.
## Fixes
1. Call useState first, then `if (spending.length === 0) return null;`.
2. `const selected = spending.find((s) => s.month === month) ?? spending[0]!;` and use selected.month as the select's value. Remove every setMonth call made during render.
3. Give both the total <p> and the "No spending this month." <p> className="total". The total is one template string.

## Context
categoryLabel, formatMonth: packages/web/src/format.ts.

## Tests
describe("review round 1") at the end of packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep the signature exactly.
