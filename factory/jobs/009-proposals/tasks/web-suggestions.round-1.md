target: packages/web/src/PlansSection.tsx
markers: goal-suggestion

## Functions

Keep the function's doc comment in the file. Current code:

```tsx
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
  };

  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setAmountValue("");
    setDateValue("");
    setError(false);
    cancelled.current = true;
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

## Failure

Test "sends nothing for an incomplete date and says why at the date field": onChange is called with targetDate null although the date input's validity.badInput is true.

## Diagnosis and fixes

A browser date input gives value "" for a half-typed or impossible date, and the form is noValidate, so it is saved as "no date".
1. Add `const [dateError, setDateError] = useState(false);` and `const dateInputRef = useRef<HTMLInputElement>(null);`; put `ref={dateInputRef}` on the date input.
2. In handleSubmit (after the saving check) compute `const badAmount = parseDollars(amountValue) === null;` and `const badDate = dateInputRef.current?.validity.badInput === true;`, call setError(badAmount) and setDateError(badDate), and return without sending if either is true.
3. On the date input: `aria-invalid={dateError ? "true" : undefined}` and `aria-describedby={dateError ? `date-error-${id}` : undefined}`.
4. Next to the amount error: `{dateError && <p role="alert" id={`date-error-${id}`}>{BAD_DATE}</p>}`.
5. handleEdit and handleCancel also call setDateError(false).
Change nothing else. An empty date with badInput false still sends null.

## Context

Everything needed is shown above; do not read other files. BAD_DATE and BAD_AMOUNT are constants at the top of the file; useRef and useState are imported.

## Tests

packages/web/src/plans.test.tsx (describe "suggestions")

## Constraints

Only the imports already in the file. No new functions at module level. Strict TypeScript.
