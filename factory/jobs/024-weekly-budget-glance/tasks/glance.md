target: packages/web/src/GlanceSection.tsx
markers: glance-table, glance-section

## Functions
```tsx
// FACTORY:BEGIN glance-table
/**
 * <div className="table-scroll" tabIndex={0}> holding <table aria-label="At a glance">: a <thead>
 * row <th scope="col">Item</th>, <th scope="col" className="amount">Amount</th>; and a <tbody> of
 * rows, each <th scope="row">label</th><td className="amount">value</td>, in this order:
 * 1. "Budget this week": formatCents(budget.budgetCents), or the text None when week.budget is
 *    null. Always shown.
 * 2. "Spent so far": formatCents(week.spentCents). Always shown.
 * 3. Only with a budget: "Left this week", or "Over budget" if remainingCents < 0; the value is
 *    formatCents(Math.abs(remainingCents)). Exactly 0 is "Left this week" with "$0.00".
 * 4. Only with a budget and shortfallCents > 0: `Short for ${formatMonth(week.month)}` (one
 *    string): formatCents(shortfallCents).
 * No inline styles. Throws nothing.
 */
function GlanceTable({ week }: { week: WeeklyBudget }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END glance-table
// FACTORY:BEGIN glance-section
/**
 * <section aria-labelledby="glance-heading"> with <h2 id="glance-heading">At a glance</h2>, then
 * in this order (each sentence is ONE string, so one text node; dates with formatDay):
 * 1. <p>: "This week: Dec 28, 2026 to Dec 31, 2026." or, when firstDate === lastDate, "This week:
 *    Mar 1, 2026.". When fewer than 7 days are covered (firstDate to lastDate, both included) the
 *    same string continues with " Only the days in December 2026 count." (formatMonth(month)).
 *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.
 * 2. <GlanceTable week={week} />
 * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,
 *    because it needs income that repeats, such as a paycheck.</p>
 * 4. <p className="note">: "Newest bank data: Dec 30, 2026."; when newestDate < firstDate the
 *    same string continues with " Nothing from this week has arrived yet, so the amount spent may
 *    be too low.". When newestDate is null the whole text is "No transactions yet.".
 * No inline styles. Throws nothing.
 */
export function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END glance-section
```

## Context
- The imports are already in the target file: formatCents(cents) -> "$1.00", formatDay("2026-12-21") -> "Dec 21, 2026",
  formatMonth("2026-12") -> "December 2026".
- WeeklyBudget type: packages/shared/src/weekly-budget.ts.
- A table in the same style: `LimitNumbers` in packages/web/src/SpendingLimitSection.tsx.

## Tests
packages/web/src/glance.test.tsx. Each <p> must have exactly one text child, so build each sentence as one template string.

## Constraints
Use only existing imports. No new top-level functions or components. No inline styles, no zod.
