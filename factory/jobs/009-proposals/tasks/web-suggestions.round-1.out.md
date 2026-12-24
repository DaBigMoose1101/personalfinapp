# patch web-suggestions.round-1

target: packages/web/src/PlansSection.tsx
markers: goal-suggestion

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `GoalSuggestion` function in `packages/web/src/PlansSection.tsx`.
Let's analyze the changes needed based on the instructions:

1. Add `const [dateError, setDateError] = useState(false);` and `const dateInputRef = useRef<HTMLInputElement>(null);`. Put `ref={dateInputRef}` on the date input.
2. In `handleSubmit` (after saving check), compute `badAmount` and `badDate`. Call `setError(badAmount)` and `setDateError(badDate)`. Return without sending if either is true.
3. On the date input: `aria-invalid={dateError ? "true" : undefined}` and `aria-describedby={dateError ? `date-error-${id}` : undefined}`.
4. Next to the amount error: `{dateError && <p role="alert" id={`date-error-${id}`}>{BAD_DATE}</p>}`.
5. `handleEdit` and `handleCancel` also call `setDateError(false)`.

Let's look at the current code and apply these changes carefully.

Current state variables:
```tsx
  const [editing, setEditing] = useState(false);
  const [amountValue, setAmountValue] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [error, setError] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
```

Add:
```tsx
  const [dateError, setDateError] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);
```

Current `handleEdit`:
```tsx
  const handleEdit = () => {
    if (saving) return;
    setEditing(true);
    setAmountValue(formatCents(targetCents).slice(1));
    setDateValue(targetDate ?? "");
    setError(false);
  };
```
Add `setDateError(false);`

Current `handleCancel`:
```tsx
  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setAmountValue("");
    setDateValue("");
    setError(false);
    cancelled.current = true;
  };
```
Add `setDateError(false);`

Current `handleSubmit`:
```tsx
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
```
Change to:
```tsx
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
```

Current JSX for date input:
```tsx
          <label>Target date (optional) <input type="date" value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
          /></label>
```
Change to:
```tsx
          <label>Target date (optional) <input type="date" ref={dateInputRef} value={dateValue}
            onChange={(e) => setDateValue(e.target.value)}
            aria-invalid={dateError ? "true" : undefined}
            aria-describedby={dateError ? `date-error-${id}` : undefined}
          /></label>
```

Current error display:
```tsx
          {error && <p role="alert" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}
```
Change to:
```tsx
          {error && <p role="alert" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}
          {dateError && <p role="alert" id={`date-error-${id}`}>{BAD_DATE}</p>}
```

Let's assemble the complete function carefully.

```tsx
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
          <button type="submit" aria

### Tool write_function

```
{"marker":"goal-suggestion","code":"// FACTORY:BEGIN goal-suggestion\nexport function GoalSuggestion({\n  proposal,\n  saving,\n  onChange,\n}: Saving & { proposal: OverviewGoalProposal }): ReactElement {\n  const [editing, setEditing] = useState(false);\n  const [amountValue, setAmountValue] = useState(\"\");\n  const [dateValue, setDateValue] = useState(\"\");\n  const [error, setError] = useState(false);\n  const [dateError, setDateError] = useState(false);\n  const amountInputRef = useRef<HTMLInputElement>(null);\n  const dateInputRef = useRef<HTMLInputElement>(null);\n  const editButtonRef = useRef<HTMLButtonElement>(null);\n  const cancelled = useRef(false);\n  const { id, name, targetCents, targetDate, current } = proposal;\n\n  useEffect(() => {\n    if (editing && amountInputRef.current) {\n      amountInputRef.current.focus();\n    } else if (cancelled.current) {\n      cancelled.current = false;\n      if (editButtonRef.current) {\n        editButtonRef.current.focus();\n      }\n    }\n  }, [editing]);\n\n  const handleEdit = () => {\n    if (saving) return;\n    setEditing(true);\n    setAmountValue(formatCents(targetCents).slice(1));\n    setDateValue(targetDate ?? \"\");\n    setError(false);\n    setDateError(false);\n  };\n\n  const handleCancel = () => {\n    if (saving) return;\n    setEditing(false);\n    setAmountValue(\"\");\n    setDateValue(\"\");\n    setError(false);\n    setDateError(false);\n    cancelled.current = true;\n  };\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n    const badAmount = parseDollars(amountValue) === null;\n    const badDate = dateInputRef.current?.validity.badInput === true;\n    setError(badAmount);\n    setDateError(badDate);\n    if (badAmount || badDate) return;\n    const dateFieldValue = dateValue.trim();\n    onChange(\"/api/goals/approve\", {\n      id,\n      targetAmount: amountValue.trim(),\n      targetDate: dateFieldValue === \"\" ? null : dateFieldValue,\n    });\n  };\n\n  return (\n    <li>\n      <p>{`Save ${formatCents(targetCents)} for ${name}` + (targetDate !== null ? ` by ${formatDay(targetDate)}` : \"\")}</p>\n      {current !== null && (\n        <p className=\"note\">{`Replaces your current goal of ${goalSummary(current.targetCents, current.targetDate)}.`}</p>\n      )}\n      {!editing ? (\n        <>\n          <button type=\"button\" aria-label={`Approve goal ${name}`} onClick={() => {\n            if (!saving) onChange(\"/api/goals/approve\", {\n              id,\n              targetAmount: formatCents(targetCents).slice(1),\n              targetDate,\n            });\n          }}\n            aria-disabled={saving ? \"true\" : undefined}>Approve</button>\n          <button type=\"button\" aria-label={`Edit goal ${name}`} ref={editButtonRef} onClick={handleEdit}\n            aria-disabled={saving ? \"true\" : undefined}>Edit</button>\n          <button type=\"button\" aria-label={`Reject goal ${name}`} onClick={() => {\n            if (!saving) onChange(\"/api/plans/reject\", { id });\n          }}\n            aria-disabled={saving ? \"true\" : undefined}>Reject</button>\n        </>\n      ) : (\n        <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n          <label>Target amount <input type=\"text\" inputMode=\"decimal\" ref={amountInputRef}\n            value={amountValue} onChange={(e) => setAmountValue(e.target.value)}\n            aria-invalid={error ? \"true\" : undefined}\n            aria-describedby={error ? `target-error-${id}` : undefined}\n          /></label>\n          <label>Target date (optional) <input type=\"date\" ref={dateInputRef} value={dateValue}\n            onChange={(e) => setDateValue(e.target.value)}\n            aria-invalid={dateError ? \"true\" : undefined}\n            aria-describedby={dateError ? `date-error-${id}` : undefined}\n          /></label>\n          {error && <p role=\"alert\" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}\n        
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

The system rejected the code because I included the FACTORY markers. I need to remove them from the code I pass to `write_function`. The markers are just boundaries in the file, not part of the function itself.

Let me rewrite the code without the FACTORY lines.

### Tool write_function

```
{"marker":"goal-suggestion","code":"export function GoalSuggestion({\n  proposal,\n  saving,\n  onChange,\n}: Saving & { proposal: OverviewGoalProposal }): ReactElement {\n  const [editing, setEditing] = useState(false);\n  const [amountValue, setAmountValue] = useState(\"\");\n  const [dateValue, setDateValue] = useState(\"\");\n  const [error, setError] = useState(false);\n  const [dateError, setDateError] = useState(false);\n  const amountInputRef = useRef<HTMLInputElement>(null);\n  const dateInputRef = useRef<HTMLInputElement>(null);\n  const editButtonRef = useRef<HTMLButtonElement>(null);\n  const cancelled = useRef(false);\n  const { id, name, targetCents, targetDate, current } = proposal;\n\n  useEffect(() => {\n    if (editing && amountInputRef.current) {\n      amountInputRef.current.focus();\n    } else if (cancelled.current) {\n      cancelled.current = false;\n      if (editButtonRef.current) {\n        editButtonRef.current.focus();\n      }\n    }\n  }, [editing]);\n\n  const handleEdit = () => {\n    if (saving) return;\n    setEditing(true);\n    setAmountValue(formatCents(targetCents).slice(1));\n    setDateValue(targetDate ?? \"\");\n    setError(false);\n    setDateError(false);\n  };\n\n  const handleCancel = () => {\n    if (saving) return;\n    setEditing(false);\n    setAmountValue(\"\");\n    setDateValue(\"\");\n    setError(false);\n    setDateError(false);\n    cancelled.current = true;\n  };\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n    const badAmount = parseDollars(amountValue) === null;\n    const badDate = dateInputRef.current?.validity.badInput === true;\n    setError(badAmount);\n    setDateError(badDate);\n    if (badAmount || badDate) return;\n    const dateFieldValue = dateValue.trim();\n    onChange(\"/api/goals/approve\", {\n      id,\n      targetAmount: amountValue.trim(),\n      targetDate: dateFieldValue === \"\" ? null : dateFieldValue,\n    });\n  };\n\n  return (\n    <li>\n      <p>{`Save ${formatCents(targetCents)} for ${name}` + (targetDate !== null ? ` by ${formatDay(targetDate)}` : \"\")}</p>\n      {current !== null && (\n        <p className=\"note\">{`Replaces your current goal of ${goalSummary(current.targetCents, current.targetDate)}.`}</p>\n      )}\n      {!editing ? (\n        <>\n          <button type=\"button\" aria-label={`Approve goal ${name}`} onClick={() => {\n            if (!saving) onChange(\"/api/goals/approve\", {\n              id,\n              targetAmount: formatCents(targetCents).slice(1),\n              targetDate,\n            });\n          }}\n            aria-disabled={saving ? \"true\" : undefined}>Approve</button>\n          <button type=\"button\" aria-label={`Edit goal ${name}`} ref={editButtonRef} onClick={handleEdit}\n            aria-disabled={saving ? \"true\" : undefined}>Edit</button>\n          <button type=\"button\" aria-label={`Reject goal ${name}`} onClick={() => {\n            if (!saving) onChange(\"/api/plans/reject\", { id });\n          }}\n            aria-disabled={saving ? \"true\" : undefined}>Reject</button>\n        </>\n      ) : (\n        <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n          <label>Target amount <input type=\"text\" inputMode=\"decimal\" ref={amountInputRef}\n            value={amountValue} onChange={(e) => setAmountValue(e.target.value)}\n            aria-invalid={error ? \"true\" : undefined}\n            aria-describedby={error ? `target-error-${id}` : undefined}\n          /></label>\n          <label>Target date (optional) <input type=\"date\" ref={dateInputRef} value={dateValue}\n            onChange={(e) => setDateValue(e.target.value)}\n            aria-invalid={dateError ? \"true\" : undefined}\n            aria-describedby={dateError ? `date-error-${id}` : undefined}\n          /></label>\n          {error && <p role=\"alert\" id={`target-error-${id}`}>{BAD_AMOUNT}</p>}\n          {dateError && <p role=\"alert\" 
```

→

```
OK: wrote 126 lines between the goal-suggestion markers; all functions written
```

## Stopped: every marker written
