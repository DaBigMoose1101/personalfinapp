target: packages/web/src/ReceiptsSection.tsx
markers: receipt-suggestion

## Functions (current code)
```ts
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
    onChange("/api/receipts/approve", { id, merchant: trimmedMerchant, amount: trimmedMerchant, date: dateValue });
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
          <label>Merchant <input type="text" ref={merchantInputRef} value={merchantValue} onChange={(e) => setMerchantValue(e.target.value)} aria-invalid={merchantError ? "true" : undefined} aria-describedby={merchantError ? "merchant-error" : undefined} /></label>
          {merchantError && <p role="alert" id="merchant-error">{BAD_MERCHANT}</p>}
          <label>Amount <input type="text" inputMode="decimal" value={amountValue} onChange={(e) => setAmountValue(e.target.value)} aria-invalid={amountError ? "true" : undefined} aria-describedby={amountError ? "amount-error" : undefined} /></label>
          {amountError && <p role="alert" id="amount-error">{BAD_AMOUNT}</p>}
          <label>Date <input type="date" ref={dateInputRef} value={dateValue} onChange={(e) => setDateValue(e.target.value)} aria-invalid={dateError ? "true" : undefined} aria-describedby={dateError ? "date-error" : undefined} /></label>
          {dateError && <p role="alert" id="date-error">{BAD_DATE}</p>}
          <button type="submit" aria-disabled={saving ? "true" : undefined}>Approve with changes</button>
          <button type="button" onClick={handleCancel} aria-disabled={saving ? "true" : undefined}>Cancel</button>
        </form>
      )}
    </li>
  );
}
```
## Output
Test "edits": after typing Merchant " Cafe " and Amount " 30 ", expected amount "30", got "Cafe".
Test "gives each receipt's errors their own ids": two receipts share the id "amount-error".

## Diagnosis and fixes
1. handleSubmit sends amount: trimmedMerchant. Send amount: amountValue.trim().
2. Put the receipt id in each error id and aria-describedby: `merchant-error-${id}`, `amount-error-${id}`, `date-error-${id}`.

## Context
Keep everything else.

## Tests
packages/web/src/receipts.test.tsx: ReceiptSuggestionItem

## Constraints
Do not read any file. No new top-level functions or imports. No `any`. Pass the code without FACTORY marker lines.
