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
const BAD_DATE = "Enter a full date, or clear the field for no date.";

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
  const base = formatCents(targetCents);
  if (targetDate === null) return base;
  return `${base} by ${formatDay(targetDate)}`;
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
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  const { id, category, limitCents, spentCents, currentLimitCents } = proposal;
  const Label = categoryLabel(category);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
    } else if (cancelled.current) {
      cancelled.current = false;
      if (editButtonRef.current) {
        editButtonRef.current.focus();
      }
    }
  }, [editing]);

  const handleEdit = () => {
    if (saving) return;
    setEditing(true);
    setValue(formatCents(limitCents).slice(1));
    setError(false);
  };

  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setValue("");
    setError(false);
    cancelled.current = true;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = parseDollars(value);
    if (parsed === null) {
      setError(true);
      return;
    }
    setError(false);
    onChange("/api/budgets/approve", { id, monthlyLimit: value.trim() });
  };

  return (
    <li>
      <p>{`Spend at most ${formatCents(limitCents)} a month on ${Label}`}</p>
      {month !== null && (
        <p className="note">{`Spent ${formatCents(spentCents)} in ${formatMonth(month)}.`}</p>
      )}
      {currentLimitCents !== null && (
        <p className="note">{`Replaces your current limit of ${formatCents(currentLimitCents)}.`}</p>
      )}
      {!editing ? (
        <>
          <button type="button" aria-label={`Approve budget for ${Label}`} onClick={() => {
            if (!saving) onChange("/api/budgets/approve", { id, monthlyLimit: formatCents(limitCents).slice(1) });
          }}
            aria-disabled={saving ? "true" : undefined}>Approve</button>
          <button type="button" aria-label={`Edit budget for ${Label}`} ref={editButtonRef} onClick={handleEdit}
            aria-disabled={saving ? "true" : undefined}>Edit</button>
          <button type="button" aria-label={`Reject budget for ${Label}`} onClick={() => {
            if (!saving) onChange("/api/plans/reject", { id });
          }}
            aria-disabled={saving ? "true" : undefined}>Reject</button>
        </>
      ) : (
        <form className="plan-form" noValidate onSubmit={handleSubmit}>
          <label>Monthly limit <input type="text" inputMode="decimal" ref={inputRef}
            value={value} onChange={(e) => setValue(e.target.value)}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? `limit-error-${id}` : undefined}
          /></label>
          {error && <p role="alert" id={`limit-error-${id}`}>{BAD_AMOUNT}</p>}
          <button type="submit" aria-disabled={saving ? "true" : undefined}>Approve with changes</button>
          <button type="button" onClick={handleCancel} aria-disabled={saving ? "true" : undefined}>Cancel</button>
        </form>
      )}
    </li>
  );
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
 * A half-typed or impossible date has value "" but validity.badInput true (read it from a ref on
 * the date input at submit). Then send nothing and show <p role="alert" id={`date-error-${id}`}>
 * with BAD_DATE, give the date input aria-invalid="true" and aria-describedby that id. The amount
 * is checked too, so both errors can show at once. Opening or cancelling the form clears both.
 */
export function GoalSuggestion({
  proposal,
  saving,
  onChange,
}: Saving & { proposal: OverviewGoalProposal }): ReactElement {
  const [editing, setEditing] = useState(false);
  const [amountValue, setAmountValue] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [error, setError] = useState(false);
  const [dateError, setDateError] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  const { id, name, targetCents, targetDate, current } = proposal;

  useEffect(() => {
    if (editing && amountInputRef.current) {
      amountInputRef.current.focus();
    } else if (cancelled.current) {
      cancelled.current = false;
      if (editButtonRef.current) {
        editButtonRef.current.focus();
      }
    }
  }, [editing]);

  const handleEdit = () => {
    if (saving) return;
    setEditing(true);
    setAmountValue(formatCents(targetCents).slice(1));
    setDateValue(targetDate ?? "");
    setError(false);
    setDateError(false);
  };

  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setAmountValue("");
    setDateValue("");
    setError(false);
    setDateError(false);
    cancelled.current = true;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const badAmount = parseDollars(amountValue) === null;
    const badDate = dateInputRef.current?.validity.badInput === true;
    setError(badAmount);
    setDateError(badDate);
    if (badAmount || badDate) return;
    const dateFieldValue = dateValue.trim();
    onChange("/api/goals/approve", {
      id,
      targetAmount: amountValue.trim(),
      targetDate: dateFieldValue === "" ? null : dateFieldValue,
    });
  };

  return (
    <li>
      <p>{`Save ${formatCents(targetCents)} for ${name}` + (targetDate !== null ? ` by ${formatDay(targetDate)}` : "")}</p>
      {current !== null && (
        <p className="note">{`Replaces your current goal of ${goalSummary(current.targetCents, current.targetDate)}.`}</p>
      )}
      {!editing ? (
        <>
          <button type="button" aria-label={`Approve goal ${name}`} onClick={() => {
            if (!saving) onChange("/api/goals/approve", {
              id,
              targetAmount: formatCents(targetCents).slice(1),
              targetDate,
            });
          }}
            aria-disabled={saving ? "true" : undefined}>Approve</button>
          <button type="button" aria-label={`Edit goal ${name}`} ref={editButtonRef} onClick={handleEdit}
            aria-disabled={saving ? "true" : undefined}>Edit</button>
          <button type="button" aria-label={`Reject goal ${name}`} onClick={() => {
            if (!saving) onChange("/api/plans/reject", { id });
          }}
            aria-disabled={saving ? "true" : undefined}>Reject</button>
        </>
      ) : (
        <form className="plan-form" noValidate onSubmit={handleSubmit}>
          <label>Target amount <input type="text" inputMode="decimal" ref={amountInputRef}
            value={amountValue} onChange={(e) => setAmountValue(e.target.value)}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? `target-error-${id}` : undefined}
          /></label>
          <label>Target date (optional) <input type="date" ref={dateInputRef} value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            aria-invalid={dateError ? "true" : undefined}
            aria-describedby={dateError ? `date-error-${id}` : undefined}
          /></label>
          {error && <p role="alert" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}
          {dateError && <p role="alert" id={`date-error-${id}`}>{BAD_DATE}</p>}
          <button type="submit" aria-disabled={saving ? "true" : undefined}>Approve with changes</button>
          <button type="button" onClick={handleCancel} aria-disabled={saving ? "true" : undefined}>Cancel</button>
        </form>
      )}
    </li>
  );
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
  return (
    <section aria-labelledby="budgets-heading">
      <h2 id="budgets-heading">Your budgets</h2>
      {month !== null && (
        <p className="note">{`Spent and left are for ${formatMonth(month)}.`}</p>
      )}
      <div className="table-scroll" tabIndex={0}>
        <table aria-labelledby="budgets-heading">
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col" className="amount">Monthly limit</th>
              <th scope="col" className="amount">Spent</th>
              <th scope="col" className="amount">Left</th>
              <th scope="col">Remove</th>
            </tr>
          </thead>
          <tbody>
            {budgets.map((budget) => {
              const { category, limitCents, spentCents } = budget;
              const label = categoryLabel(category);
              const leftCents = limitCents - spentCents;
              return (
                <tr key={category}>
                  <th scope="row">{label}</th>
                  <td className="amount">{formatCents(limitCents)}</td>
                  <td className="amount">{formatCents(spentCents)}</td>
                  <td className="amount">
                    {spentCents > limitCents
                      ? `${formatCents(spentCents - limitCents)} over`
                      : formatCents(leftCents)}
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Remove budget for ${label}`}
                      aria-disabled={saving ? "true" : undefined}
                      onClick={saving ? undefined : () => onChange("/api/budgets/remove", { category })}
                    >Remove</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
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
  return (
    <section aria-labelledby="goals-heading">
      <h2 id="goals-heading">Your goals</h2>
      <ul className="rules">
        {goals.map((goal) => (
          <li key={goal.name}>
            <span className="merchant">{String(goal.name)}</span>
            <span>{formatCents(goal.targetCents)}</span>
            {goal.targetDate !== null && (
              <span className="note">{`by ${formatDay(goal.targetDate)}`}</span>
            )}
            <button
              type="button"
              aria-label={`Remove goal ${String(goal.name)}`}
              aria-disabled={saving ? "true" : undefined}
              onClick={saving ? undefined : () => onChange("/api/goals/remove", { name: goal.name })}
            >Remove</button>
          </li>
        ))}
      </ul>
    </section>
  );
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
  const hasProposals = budgetProposals.length > 0 || goalProposals.length > 0;
  const hasBudgets = budgets.length > 0;
  const hasGoals = goals.length > 0;

  if (!hasProposals && !hasBudgets && !hasGoals) {
    return null;
  }

  return (
    <>
      {hasProposals && (
        <section aria-labelledby="suggested-plans-heading">
          <h2 id="suggested-plans-heading">Suggested budgets and goals</h2>
          <ul className="rules">
            {budgetProposals.map((proposal) => (
              <BudgetSuggestion
                key={proposal.id}
                proposal={proposal}
                month={month}
                saving={saving}
                onChange={onChange}
              />
            ))}
            {goalProposals.map((proposal) => (
              <GoalSuggestion
                key={proposal.id}
                proposal={proposal}
                saving={saving}
                onChange={onChange}
              />
            ))}
          </ul>
        </section>
      )}
      {hasBudgets && (
        <BudgetTable
          budgets={budgets}
          month={month}
          saving={saving}
          onChange={onChange}
        />
      )}
      {hasGoals && (
        <GoalList
          goals={goals}
          saving={saving}
          onChange={onChange}
        />
      )}
    </>
  );
}
// FACTORY:END plans-section
