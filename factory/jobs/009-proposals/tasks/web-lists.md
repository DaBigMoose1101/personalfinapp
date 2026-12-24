target: packages/web/src/PlansSection.tsx
markers: budget-table, goal-list, plans-section

## Functions

```ts
// FACTORY:BEGIN budget-table
/**
 * The approved budgets:
 * <section aria-labelledby="budgets-heading">
 *   <h2 id="budgets-heading">Your budgets</h2>
 *   <p className="note">{`Spent and left are for ${formatMonth(month)}.`}</p>  (only if month is not null)
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-labelledby="budgets-heading">
 *       <thead> one row of <th scope="col">: Category, Monthly limit, Spent, Left, Remove
 *         (Monthly limit, Spent and Left have className="amount")
 *       <tbody> one <tr key={category}> per budget, in order:
 *         <th scope="row">{categoryLabel(category)}</th>
 *         <td className="amount"> formatCents(limitCents), then formatCents(spentCents), then Left:
 *           formatCents(limitCents - spentCents), or `${formatCents(spentCents - limitCents)} over`
 *           (one string) when spentCents > limitCents
 *         <td><button type="button" aria-label={`Remove budget for ${categoryLabel(category)}`}>Remove</button></td>
 * Remove: onChange("/api/budgets/remove", { category }). While `saving`, aria-disabled="true"
 * (never the disabled attribute) and clicks do nothing.
 */
export function BudgetTable({
  budgets,
  month,
  saving,
  onChange,
}: Saving & { budgets: OverviewBudget[]; month: string | null }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END budget-table

// FACTORY:BEGIN goal-list
/**
 * The approved goals:
 * <section aria-labelledby="goals-heading">
 *   <h2 id="goals-heading">Your goals</h2>
 *   <ul className="rules"> one <li key={name}> per goal, in order:
 *     <span className="merchant">{name}</span> <span>{formatCents(targetCents)}</span>
 *     <span className="note">{`by ${formatDay(targetDate)}`}</span>  (only with a date)
 *     <button type="button" aria-label={`Remove goal ${name}`}>Remove</button>
 * Remove: onChange("/api/goals/remove", { name }). While `saving`, aria-disabled="true" (never
 * the disabled attribute) and clicks do nothing. Names only ever as React text.
 */
export function GoalList({ goals, saving, onChange }: Saving & { goals: OverviewGoal[] }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END goal-list

// FACTORY:BEGIN plans-section
/**
 * Null when all four lists are empty. Otherwise a fragment of three conditional children, written
 * as <>{a && ..}{b && ..}{c && ..}</> (no array), so each keeps its position and an open form
 * survives live updates:
 * 1. if there is any proposal:
 *    <section aria-labelledby="suggested-plans-heading">
 *      <h2 id="suggested-plans-heading">Suggested budgets and goals</h2>
 *      <ul className="rules"> a BudgetSuggestion key={id} per budgetProposals item, then a
 *        GoalSuggestion key={id} per goalProposals item
 * 2. if budgets is not empty: <BudgetTable budgets month saving onChange>
 * 3. if goals is not empty: <GoalList goals saving onChange>
 */
export function PlansSection({
  budgetProposals,
  goalProposals,
  budgets,
  goals,
  month,
  saving,
  onChange,
}: Props): ReactElement | null {
  throw new Error("not implemented");
}
// FACTORY:END plans-section
```

## Context

- packages/web/src/RulesSection.tsx: the model for the list, saving buttons and the section fragment.
- BudgetSuggestion({ proposal, month, saving, onChange }) and GoalSuggestion({ proposal, saving, onChange }) are in the same file, above; each renders its own <li>.
- CSS classes "rules", "table-scroll", "amount", "note", "merchant" exist.

## Tests

packages/web/src/plans.test.tsx (describe "approved plans", "in the dashboard")

## Constraints

Only the imports already in the file. No new functions or components at module level. No inline styles. Strict TypeScript with noUncheckedIndexedAccess.
