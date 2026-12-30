target: packages/web/src/TransactionsSection.tsx
markers: receipt-note

## Functions (current code)
```tsx
/**
 * What a transaction's email receipt adds under its name. null when transaction.receipt is null.
 * Otherwise a <div className="receipt-note"> with a <p> and a <button type="button">, where
 * receipt = transaction.receipt:
 * - bank transaction (accountId is not EMAIL_ACCOUNT_ID): <p> is the one string
 *   `Receipt: <merchant>, <formatDay(date)>, "<subject>"`; the button's text is "Not this receipt",
 *   its aria-label `Not this receipt: <merchant>, <formatDay(receipt.date)>`, and a click calls
 *   onChange("/api/receipts/unmatch", { id: receipt.id });
 * - email expense (accountId is EMAIL_ACCOUNT_ID): <p> is `From the email "<subject>"`; the button's
 *   text is "Remove", its aria-label `Remove expense: <merchant>, <formatDay(receipt.date)>`, and
 *   a click calls onChange("/api/receipts/reject", { id: receipt.id }).
 * While `saving` the button has aria-disabled="true" (never the disabled attribute) and clicks do
 * nothing. All email text is React text.
 */
function ReceiptNote({ transaction, saving, onChange }: { transaction: OverviewTransaction; saving: boolean; onChange: Change }): ReactElement | null {
  const receipt = transaction.receipt;
  if (receipt === null) return null;

  const isEmailExpense = transaction.accountId === EMAIL_ACCOUNT_ID;
  const { merchant, date: receiptDate, subject, id: receiptId } = receipt;

  const handleClick = () => {
    if (saving) return;
    if (isEmailExpense) {
      onChange("/api/receipts/reject", { id: receiptId });
    } else {
      onChange("/api/receipts/unmatch", { id: receiptId });
    }
  };

  return (
    <div className="receipt-note">
      <p>
        {isEmailExpense
          ? `From the email "${subject}"`
          : `Receipt: ${merchant}, ${formatDay(receiptDate)}, "${subject}"`}
      </p>
      <button
        type="button"
        onClick={handleClick}
        aria-disabled={saving ? "true" : undefined}
        aria-label={isEmailExpense
          ? `Remove expense: ${merchant}, ${formatDay(receiptDate)}`
          : `Not this receipt: ${merchant}, ${formatDay(receiptDate)}`}
      >
        {isEmailExpense ? "Remove" : "Not this receipt"}
      </button>
    </div>
  );
}
```
## Output
Clicking "Remove" on an email expense rejects it at once, which is permanent. The tests expect it to ask first.

## Diagnosis and fixes
1. For the email expense only (accountId === EMAIL_ACCOUNT_ID), clicking "Remove" does not call onChange; unless saving, it starts asking. "Not this receipt" stays as it is.
2. State: const [asking, setAsking] = useState(false); const [cancelled, setCancelled] = useState(false). useState is already imported. Call both hooks BEFORE the `return null`.
3. While asking, instead of the "Remove" button render a fragment holding:
   - <p>Remove this expense? That email can't be submitted again.</p>
   - <button type="button"> with text "Remove", aria-label `Confirm removing expense: <merchant>, <formatDay(receipt.date)>`, aria-disabled={saving ? "true" : undefined}; click: unless saving, onChange("/api/receipts/reject", { id: receipt.id }) and setAsking(false);
   - <button type="button" autoFocus> with text "Cancel", aria-label `Cancel removing expense: <merchant>, <formatDay(receipt.date)>`; click: setCancelled(true), setAsking(false).
4. The first "Remove" button gets autoFocus={cancelled} so focus returns to it after Cancel. Keep its text, aria-label and aria-disabled.
5. The paragraph `From the email "..."` stays visible while asking. Keep the outer <div className="receipt-note">.

## Context
The same pattern as PastImports in ImportSection.tsx (no window.confirm).

## Tests
packages/web/src/receipts.test.tsx: "transactions with receipts"

## Constraints
Do not read any file. No new top-level functions, constants or imports. No `any`. Pass write_function the code only, without FACTORY marker lines. React text only, no inline styles. Also update the doc comment above the function to describe the confirmation.
