target: packages/web/src/PlansSection.tsx
markers: budget-suggestion, goal-suggestion

## Functions

Keep each function's doc comment in the file. Current code:

```tsx
// FACTORY:BEGIN budget-suggestion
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
  const { id, category, limitCents, spentCents, currentLimitCents } = proposal;
  const Label = categoryLabel(category);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
    }
  }, [editing]);

  const handleEdit = () => {
    setEditing(true);
    setValue(formatCents(limitCents).slice(1));
    setError(false);
  };

  const handleCancel = () => {
    setEditing(false);
    setValue("");
    setError(false);
    if (editButtonRef.current) {
      editButtonRef.current.focus();
    }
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
export function GoalSuggestion({
  proposal,
  saving,
  onChange,
}: Saving & { proposal: OverviewGoalProposal }): ReactElement {
  const [editing, setEditing] = useState(false);
  const [amountValue, setAmountValue] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [error, setError] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const { id, name, targetCents, targetDate, current } = proposal;

  useEffect(() => {
    if (editing && amountInputRef.current) {
      amountInputRef.current.focus();
    }
  }, [editing]);

  const handleEdit = () => {
    setEditing(true);
    setAmountValue(formatCents(targetCents).slice(1));
    setDateValue(targetDate ?? "");
    setError(false);
  };

  const handleCancel = () => {
    setEditing(false);
    setAmountValue("");
    setDateValue("");
    setError(false);
    if (editButtonRef.current) {
      editButtonRef.current.focus();
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const parsed = parseDollars(amountValue);
    if (parsed === null) {
      setError(true);
      return;
    }
    setError(false);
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
          <label>Target date (optional) <input type="date" value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
          /></label>
          {error && <p role="alert" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}
          <button type="submit" aria-disabled={saving ? "true" : undefined}>Approve with changes</button>
          <button type="button" onClick={handleCancel} aria-disabled={saving ? "true" : undefined}>Cancel</button>
        </form>
      )}
    </li>
  );
}
// FACTORY:END goal-suggestion
```

## Failures

- "edits a budget/goal ... Cancel": after Cancel, document.activeElement is body, expected the Edit button.
- "blocks every click and submit while saving": after clicking every button while saving, the form is gone (Cancel still worked).

## Diagnosis and fixes

1. In handleCancel, editButtonRef.current is null because the Edit button is not rendered while the form is open. Do not focus there. Add `const cancelled = useRef(false);`, set it true in handleCancel, and in the useEffect on [editing]: if editing, focus the input; else if cancelled.current, set it false and focus editButtonRef.current.
2. handleEdit and handleCancel must start with `if (saving) return;`.
Apply both fixes to both functions. Change nothing else.

## Context

Everything needed is shown above; do not read other files. useRef and useEffect are already imported.

## Tests

packages/web/src/plans.test.tsx (describe "suggestions")

## Constraints

Only the imports already in the file. No new functions at module level. Strict TypeScript.
