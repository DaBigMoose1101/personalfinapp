target: packages/web/src/SpendingSection.tsx
markers: spending-section

## Functions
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
 *   <p>Total: {total}</p>   (one string, for example "Total: $12.00")
 *   then, if the month has no groups, <p>No spending this month.</p>, else
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Spending by category">
 *       <thead> row of <th scope="col">: Category, Share, Amount (the last two className "amount")
 *       <tbody> one <tr> per group (key: category ?? "unlabeled"): <th scope="row"> with
 *       categoryLabel(group.category ?? null), then <td className="amount"> share ?? "-" and
 *       <td className="amount"> amount
 * total and amount are already formatted strings; show them as they are.
 * The chosen month is state: at first the newest. It is kept when `spending` changes; if it is no
 * longer in the list, the newest is shown.
 */
export function SpendingSection({ spending }: { spending: MonthlySpending[] }): ReactElement | null {
  throw new Error("not implemented");
}
// ```

## Context
MonthlySpending { month, total, groups: { category?: Category | null; amount: string; share: string | null; count }[] } is in packages/shared/src/reports.ts. categoryLabel, formatMonth: packages/web/src/format.ts. packages/web/src/CashFlowSection.tsx shows the " (so far)" logic and table style.

## Tests
describe("spending by category") in packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
All hooks come before the early return.
