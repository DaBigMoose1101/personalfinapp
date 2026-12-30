# patch ReceiptsSection.tsx.patch-1

target: packages/web/src/ReceiptsSection.tsx
markers: receipt-suggestion

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two issues in `ReceiptSuggestionItem` in `packages/web/src/ReceiptsSection.tsx`.
The markers are `receipt-suggestion`.
The current code is provided.

Issues to fix:
1. `handleSubmit` sends `amount: trimmedMerchant` instead of `amount: amountValue.trim()`.
2. Error ids (`merchant-error`, `amount-error`, `date-error`) and `aria-describedby` attributes need to include the receipt id: `merchant-error-${id}`, `amount-error-${id}`, `date-error-${id}`.

Let's locate the exact lines in the provided code to modify.

Current `handleSubmit`:
```ts
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmedMerchant = merchantValue.trim();
    const badMerchant = trimmedMerchant.length === 0 || trimmedMerchant.length > 80 || trimmedMerchant === "__proto__" || cleanBankText(trimmedMerchant) !== trimmedMerchant;
    const badAmount = parseDollars(amountValue) === null;
    const badDate = dateValue.length === 0 || (dateInputRef.current?.validity.badInput === true);
    setMerchantError(badMerchant);
    setAmountError(badAmount);
    setDateError(badDate);
    if (badMerchant || badAmount || badDate) return;
    onChange("/api/receipts/approve", { id, merchant: trimmedMerchant, amount: trimmedMerchant, date: dateValue });
  };
```
Fix 1: Change `amount: trimmedMerchant` to `amount: amountValue.trim()`.

Current JSX error parts:
```tsx
          {merchantError && <p role="alert" id="merchant-error">{BAD_MERCHANT}</p>}
          ...
          aria-describedby={merchantError ? "merchant-error" : undefined} />
          ...
          {amountError && <p role="alert" id="amount-error">{BAD_AMOUNT}</p>}
          ...
          aria-describedby={amountError ? "amount-error" : undefined} />
          ...
          {dateError && <p role="alert" id="date-error">{BAD_DATE}</p>}
          ...
          aria-describedby={dateError ? "date-error" : undefined} />
```
Fix 2: Change all `"merchant-error"` to `"merchant-error-${id}"`, `"amount-error"` to `"amount-error-${id}"`, `"date-error"` to `"date-error-${id}"`.

Wait, the `id` is from `const { id, merchant, amountCents, date } = receipt;`. So `id` is available in the JSX scope.

Let's rewrite the entire function with these fixes.

Check constraints:
- Keep signature exactly the same.
- Keep doc comment exactly the same.
- No new imports.
- Pass code without FACTORY marker lines.
- Write complete function.

Let's assemble the corrected function.

```tsx
/**
 * One receipt that matched nothing: <li> with <ReceiptDetails receipt>, then
 * <p>It doesn't count until you approve it.</p>, then either three buttons or the edit form.
 * Follow GoalSuggestion in PlansSection.tsx for editing, focus, errors and `saving` (while saving:
 * aria-disabled="true", never the disabled attribute, and clicks and submits do nothing).
 * `name` below is `<merchant>, <formatCents(amountCents)>`.
 * Buttons: "Approve" (aria-label `Approve receipt <name>`): onChange("/api/receipts/approve",
 * { id, merchant, amount: formatCents(amountCents).slice(1), date }); "Edit" (aria-label `Edit
 * receipt <name>`); "Reject" (aria-label `Reject receipt <name>`): onChange("/api/receipts/reject",
 * { id }).
 * Edit: <form className="plan-form" noValidate> with labels "Merchant" (text input, focused when
 * the form opens), "Amount" (text, inputMode="decimal") and "Date" (type="date"), filled with the
 * current values (amount without "$"), then "Approve with changes" (submit) and "Cancel"
 * (type="button"). Cancel closes, drops the edits and puts focus back on Edit.
 * Submit checks all three, and shows each failed one as <p role="alert" id=...> with the input's
 * aria-invalid="true" and aria-describedby: merchant (trimmed) is empty, longer than 80, equal to
 * "__proto__" or changed by cleanBankText: BAD_MERCHANT; parseDollars(amount) null: BAD_AMOUNT;
 * date empty or the input's validity.badInput: BAD_DATE. All good: onChange(
 * "/api/receipts/approve", { id, merchant: trimmed, amount: trimmed, date }). The form stays open.
 */
export function ReceiptSuggestionItem({ receipt, saving, onChange }: Saving & { receipt: OverviewReceiptSuggestion }): ReactElement {
  const [editing, setEditing] = useState(false);
  const [merchantValue, setMerchantValue] = useState("");
  const [amountValue, setAmountValue] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [merchantError, setMerchantError] = useState(false);
  const [amountError, setAmountError] = useState(false);
  const [dateError, setDateError] = useState(false);
  const merchantInputRef = useRef<HTMLInputElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const cancelled = useRef(false);
  const { id, merchant, amountCents, date } = receipt;
  const name = `${merchant}, ${formatCents(amountCents)}`;

  useEffect(() => {
    if (editing && merchantInputRef.current) {
      merchantInputRef.current.focus();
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
    setMerchantValue(merchant);
    setAmountValue(formatCents(amountCents).slice(1));
    setDateValue(date);
    setMerchantError(false);
    setAmountError(false);
    setDateError(false);
  };

  const handleCancel = () => {
    if (saving) return;
    setEditing(false);
    setMerchantValue("");
    setAmountValue("");
    setDateValue("");
    setMerchantError(false);
    setAmountError(false);
    setDateError(false);
    cancelled.current = true;
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmedMerchant = merchantValue.trim();
    const badMerchant = trimmedMerchant.length === 0 || trimmedMerchant.length > 80 || trimmedMerchant === "__proto__" || cleanBankText(trimmedMerchant) !== trimmedMerchant;
    const badAmount = parseDollars(amountValue) === null;
    const badDate = dateValue.length === 0 || (dateInputRef.current?.validity.badInput === true);
    setMerchantError(badMerchant);
    setAmountError(badAmount);
    setDateError(badDate);
    if (badMerchant || badAmount || badDate) return;
    onChange("/api/receipts/approve", { id, merchant: trimmedMerchant, amount: amountValue.trim(), date: dateValue });
  };

  const dateInputRef = useRef<HTMLInputElement>(null);

  return (
    <li>
      <ReceiptDetails receipt={receipt} />
      <p>It doesn't count until you approve it.</p>
      {!editing ? (
        <>
          <button
            type="button"
            aria-label={`Approve receipt ${name}`}
            aria-disabled={saving ? "true" : undefined}
            onClick={saving ? undefined : () => onChange("/api/receipts/approve", { id, merchant, amount: formatCents(amountCents).slice(1), date })}
          >Approve</button>
          <button
            type="button"
            aria-label={`Edit receipt ${name}`}
            ref={editButtonRef}
            aria-disabled={saving ? "true" : undefined}
            onClick={handleEdit}
          >Edit</button>
          <button
            type="button"
            aria-label={`Reject receipt ${name}`}
            aria-disabled={saving ? "true" : undefined}
            onClick={saving ? undefined : () => onChange("/api/receipts/reject", { id })}
          >Reject</button>
        </>
      ) : (
        <form className="plan-form" noValidate onSubmit={handleSubmit}>
          <label>Merchant <input type="text" ref={merchantInputRef} value={merchantValue} onChange={(e) => setMerchantValue(e.target.value)} aria-invalid={merchantError ? "true" : undefined} aria-describedby={merchantError ? `merchant-error-${id}` : undefined} /></label>
          {merchantError && <p role="alert" id={`merchant-error-${id}`}>{BAD_MERCHANT}</p>}


### Tool write_function

```
{"marker":"receipt-suggestion","code":"/**\n * One receipt that matched nothing: <li> with <ReceiptDetails receipt>, then\n * <p>It doesn't count until you approve it.</p>, then either three buttons or the edit form.\n * Follow GoalSuggestion in PlansSection.tsx for editing, focus, errors and `saving` (while saving:\n * aria-disabled=\"true\", never the disabled attribute, and clicks and submits do nothing).\n * `name` below is `<merchant>, <formatCents(amountCents)>`.\n * Buttons: \"Approve\" (aria-label `Approve receipt <name>`): onChange(\"/api/receipts/approve\",\n * { id, merchant, amount: formatCents(amountCents).slice(1), date }); \"Edit\" (aria-label `Edit\n * receipt <name>`); \"Reject\" (aria-label `Reject receipt <name>`): onChange(\"/api/receipts/reject\",\n * { id }).\n * Edit: <form className=\"plan-form\" noValidate> with labels \"Merchant\" (text input, focused when\n * the form opens), \"Amount\" (text, inputMode=\"decimal\") and \"Date\" (type=\"date\"), filled with the\n * current values (amount without \"$\"), then \"Approve with changes\" (submit) and \"Cancel\"\n * (type=\"button\"). Cancel closes, drops the edits and puts focus back on Edit.\n * Submit checks all three, and shows each failed one as <p role=\"alert\" id=...> with the input's\n * aria-invalid=\"true\" and aria-describedby: merchant (trimmed) is empty, longer than 80, equal to\n * \"__proto__\" or changed by cleanBankText: BAD_MERCHANT; parseDollars(amount) null: BAD_AMOUNT;\n * date empty or the input's validity.badInput: BAD_DATE. All good: onChange(\n * \"/api/receipts/approve\", { id, merchant: trimmed, amount: trimmed, date }). The form stays open.\n */\nexport function ReceiptSuggestionItem({ receipt, saving, onChange }: Saving & { receipt: OverviewReceiptSuggestion }): ReactElement {\n  const [editing, setEditing] = useState(false);\n  const [merchantValue, setMerchantValue] = useState(\"\");\n  const [amountValue, setAmountValue] = useState(\"\");\n  const [dateValue, setDateValue] = useState(\"\");\n  const [merchantError, setMerchantError] = useState(false);\n  const [amountError, setAmountError] = useState(false);\n  const [dateError, setDateError] = useState(false);\n  const merchantInputRef = useRef<HTMLInputElement>(null);\n  const editButtonRef = useRef<HTMLButtonElement>(null);\n  const cancelled = useRef(false);\n  const { id, merchant, amountCents, date } = receipt;\n  const name = `${merchant}, ${formatCents(amountCents)}`;\n\n  useEffect(() => {\n    if (editing && merchantInputRef.current) {\n      merchantInputRef.current.focus();\n    } else if (cancelled.current) {\n      cancelled.current = false;\n      if (editButtonRef.current) {\n        editButtonRef.current.focus();\n      }\n    }\n  }, [editing]);\n\n  const handleEdit = () => {\n    if (saving) return;\n    setEditing(true);\n    setMerchantValue(merchant);\n    setAmountValue(formatCents(amountCents).slice(1));\n    setDateValue(date);\n    setMerchantError(false);\n    setAmountError(false);\n    setDateError(false);\n  };\n\n  const handleCancel = () => {\n    if (saving) return;\n    setEditing(false);\n    setMerchantValue(\"\");\n    setAmountValue(\"\");\n    setDateValue(\"\");\n    setMerchantError(false);\n    setAmountError(false);\n    setDateError(false);\n    cancelled.current = true;\n  };\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n    const trimmedMerchant = merchantValue.trim();\n    const badMerchant = trimmedMerchant.length === 0 || trimmedMerchant.length > 80 || trimmedMerchant === \"__proto__\" || cleanBankText(trimmedMerchant) !== trimmedMerchant;\n    const badAmount = parseDollars(amountValue) === null;\n    const badDate = dateValue.length === 0 || (dateInputRef.current?.validity.badInput === true);\n    setMerchantError(badMerchant);\n    setAmountError(badAmount);\n    setDateError(badDate);\n    if (badMerchant || badAmount || badDate) return;\n    onChange(\"/api/receipts/app
```

→

```
OK: wrote 125 lines between the receipt-suggestion markers; all functions written
```

## Stopped: every marker written
