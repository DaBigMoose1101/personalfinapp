// Budgets and savings goals: the agent's suggestions, and the plans the user approved.
import type {
  OverviewBudget,
  OverviewBudgetProposal,
  OverviewGoal,
  OverviewGoalProposal,
} from "@finapp/shared/overview";
import { formatCents, parseDollars } from "@finapp/shared/money";
import { useEffect, useRef, useState, type FormEvent, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { categoryLabel, formatDay, formatMonth } from "./format.ts";

const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";

type Saving = { saving: boolean; onChange: Change };
type Props = Saving & {
  budgetProposals: OverviewBudgetProposal[];
  goalProposals: OverviewGoalProposal[];
  budgets: OverviewBudget[];
  goals: OverviewGoal[];
  /** The newest month with data, YYYY-MM, or null. */
  month: string | null;
};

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
