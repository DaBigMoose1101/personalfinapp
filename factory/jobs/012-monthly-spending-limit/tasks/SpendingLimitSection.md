target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary, limit-items-table

## Functions
```ts
// FACTORY:BEGIN limit-summary
/**
 * The headline, as a fragment, in this order:
 * - only if shortfallCents is 0: <p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>
 * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
 *   when daysLeft < 7 the sentence is instead
 *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:
 *   perWeekCents); daysLeft of exactly 7 says "a week";
 * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>
 * - <p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>
 * Each sentence is one string. Throws nothing.
 */
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-summary
```
```ts
// FACTORY:BEGIN limit-items-table
/**
 * A fragment of:
 * - <h3>What is counted this month</h3>
 * - <div className="table-scroll" tabIndex={0}> with <table aria-label="What is counted this month">:
 *   a <thead> row of <th scope="col">: Date, Name, Type, Status, Amount (Amount has
 *   className="amount"); a <tbody> with one <tr> per item, in order (key: its index):
 *   <th scope="row" className="date">formatDay(date)</th>, <td className="name-cell">{name}</td>,
 *   <td>KINDS[kind]</td>, <td>"Expected" if expected else "Done"</td>,
 *   <td className="amount">: formatCents(amountCents) for "income", formatCents(-amountCents) for
 *   every other kind</td>.
 * Names are bank text: only ever React text. No inline styles. An empty list gives an empty tbody.
 */
function LimitItems({ items }: { items: LimitItem[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END limit-items-table
```

## Context
- KINDS and days(n): top of packages/web/src/SpendingLimitSection.tsx
- formatDay("2026-12-22") -> "Dec 22, 2026", formatMonth("2026-12") -> "December 2026": packages/web/src/format.ts (imported)
- formatCents: @finapp/shared/money (imported)
- Types SpendingLimit, LimitItem: packages/shared/src/spending-limit.ts
- LimitNumbers in the same file shows the table markup style

## Tests
packages/web/src/spending-limit.test.tsx

## Constraints
Allowed imports: only those already at the top of the file. No inline styles, no dangerouslySetInnerHTML. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions.
