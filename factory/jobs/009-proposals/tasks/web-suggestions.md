target: packages/web/src/PlansSection.tsx
markers: goal-summary, budget-suggestion, goal-suggestion

## Functions

```ts
// FACTORY:BEGIN goal-summary
/**
 * A goal's amount and date as words: formatCents(targetCents), followed by
 * " by <formatDay(targetDate)>" when targetDate is not null. (5000_00, "2027-06-01") gives
 * "$5,000.00 by Jun 1, 2027"; (500000, null) gives "$5,000.00".
 */
export function goalSummary(targetCents: number, targetDate: string | null): string {
  throw new Error("not implemented");
}
// FACTORY:END goal-summary

// FACTORY:BEGIN budget-suggestion
/**
 * One suggested budget, as an <li> (no key here). <Label> below is categoryLabel(category).
 * Not editing:
 *   <p>{`Spend at most ${formatCents(limitCents)} a month on <Label>`}</p>
 *   <p className="note">{`Spent ${formatCents(spentCents)} in ${formatMonth(month)}.`}</p>  (only if month is not null)
 *   <p className="note">{`Replaces your current limit of ${formatCents(currentLimitCents)}.`}</p>  (only if not null)
 *   three type="button" buttons with text Approve, Edit, Reject and aria-label
 *   `Approve budget for <Label>`, `Edit budget for <Label>`, `Reject budget for <Label>`.
 * Approve: onChange("/api/budgets/approve", { id, monthlyLimit: formatCents(limitCents).slice(1) })
 *   (so 45000 is sent as "450.00"). Reject: onChange("/api/plans/reject", { id }).
 * Edit swaps the three buttons (the <p> lines stay) for
 *   <form className="plan-form" noValidate>
 *     <label>Monthly limit <input type="text" inputMode="decimal"></label>  (controlled)
 *     the error <p role="alert" id={useId-or-`limit-error-${id}`}>{BAD_AMOUNT}</p>, only when shown
 *     <button type="submit">Approve with changes</button> <button type="button">Cancel</button>
 * The field starts with formatCents(limitCents).slice(1) each time the form is opened.
 * Submitting (preventDefault): if parseDollars(text) is null, show the error, give the input
 * aria-invalid="true" and aria-describedby the error's id, and send nothing; else remove the
 * error and onChange("/api/budgets/approve", { id, monthlyLimit: text.trim() }). The form stays
 * open with the typed text (the list removes this item when the save succeeds; after a server
 * error, or a new `proposal` object with the same id from a live update, the text must remain: so
 * never copy props into the field after opening).
 * Cancel closes the form and drops the edits and the error.
 * Focus: when the form opens, focus moves to the input; after Cancel it moves back to the Edit
 * button (useRef and useEffect; do not move focus on first render).
 * While `saving`: every button (also submit) has aria-disabled="true" (never the disabled
 * attribute) and does nothing, including submitting the form with Enter.
 */
export function BudgetSuggestion({
  proposal,
  month,
  saving,
  onChange,
}: Saving & { proposal: OverviewBudgetProposal; month: string | null }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END budget-suggestion

// FACTORY:BEGIN goal-suggestion
/**
 * One suggested goal, as an <li> (no key here). Behaves like BudgetSuggestion (same editing,
 * focus, error, saving and live-update rules), with these differences:
 *   <p>{`Save ${formatCents(targetCents)} for ${name}`} followed, in the same string, by
 *     ` by ${formatDay(targetDate)}` when there is a date</p>  ("Save " + formatCents + " for " +
 *     name + date part, one string)
 *   <p className="note">{`Replaces your current goal of ${goalSummary(current.targetCents, current.targetDate)}.`}</p>
 *     only when current is not null. No "Spent" line.
 *   aria-labels `Approve goal <name>`, `Edit goal <name>`, `Reject goal <name>`.
 * Approve: onChange("/api/goals/approve", { id, targetAmount: formatCents(targetCents).slice(1), targetDate })
 * Reject: onChange("/api/plans/reject", { id }).
 * The form's fields: <label>Target amount <input type="text" inputMode="decimal"></label> (gets
 * focus, error and aria attributes) and <label>Target date (optional) <input type="date"></label>
 * starting as targetDate ?? "". Submit sends { id, targetAmount: text.trim(), targetDate: the
 * date field's value, or null when empty }. The name is bank-derived text: only ever React text.
 */
export function GoalSuggestion({
  proposal,
  saving,
  onChange,
}: Saving & { proposal: OverviewGoalProposal }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END goal-suggestion
```

## Context

- packages/web/src/RulesSection.tsx: the same list style, button and saving conventions.
- BAD_AMOUNT, type Saving, and the imports (useState, useRef, useEffect, FormEvent, parseDollars, formatCents, categoryLabel, formatDay, formatMonth) are at the top of the file.
- goalSummary returns "$5,000.00 by Jun 1, 2027" (or without the "by" part).
- Proposal types (OverviewBudgetProposal, OverviewGoalProposal): packages/shared/src/overview.ts.
- Each <p> holds one string (use a template literal). The error id can be `limit-error-${proposal.id}` / `target-error-${proposal.id}`.
- CSS class "plan-form" already exists.

## Tests

packages/web/src/plans.test.tsx (describe "goalSummary", "suggestions", "in the dashboard")

## Constraints

Only the imports already in the file. No new functions or components at module level (local arrow functions inside a body are fine). No inline styles. Strict TypeScript with noUncheckedIndexedAccess.
