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
 *   a click does not remove (removing is permanent): it asks. While asking, that button is replaced
 *   by <p>Remove this expense? That email can't be submitted again.</p>, a "Remove" button
 *   (aria-label `Confirm removing expense: ...`) which calls onChange("/api/receipts/reject",
 *   { id: receipt.id }) and stops asking, and a "Cancel" button (autoFocus, aria-label `Cancel
 *   removing expense: ...`) which stops asking and gives the focus back to "Remove".
 * While `saving` the button has aria-disabled="true" (never the disabled attribute) and clicks do
 * nothing. All email text is React text.
 */
function ReceiptNote({ transaction, saving, onChange }: { transaction: OverviewTransaction; saving: boolean; onChange: Change }): ReactElement | null {
  const receipt = transaction.receipt;
  if (receipt === null) return null;

  const isEmailExpense = transaction.accountId === EMAIL_ACCOUNT_ID;
  const { merchant, date: receiptDate, subject, id: receiptId } = receipt;
  const [asking, setAsking] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  const handleClick = () => {
    if (saving) return;
    if (isEmailExpense) {
      setAsking(true);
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
      {isEmailExpense && asking ? (
        <>
          <p>Remove this expense? That email can't be submitted again.</p>
          <button
            type="button"
            onClick={() => {
              if (!saving) {
                onChange("/api/receipts/reject", { id: receiptId });
                setAsking(false);
              }
            }}
            aria-disabled={saving ? "true" : undefined}
            aria-label={`Confirm removing expense: ${merchant}, ${formatDay(receiptDate)}`}
          >
            Remove
          </button>
          <button type="button" autoFocus onClick={() => { setCancelled(true); setAsking(false); }} aria-label={`Cancel removing expense: ${merchant}, ${formatDay(receiptDate)}`}>
            Cancel
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          autoFocus={cancelled}
          aria-disabled={saving ? "true" : undefined}
          aria-label={isEmailExpense
            ? `Remove expense: ${merchant}, ${formatDay(receiptDate)}`
            : `Not this receipt: ${merchant}, ${formatDay(receiptDate)}`}
        >
          {isEmailExpense ? "Remove" : "Not this receipt"}
        </button>
      )}
    </div>
  );
}
```
## Output
Test "keeps working when a shown transaction gains or loses its receipt" fails: React error "Rendered more hooks than during the previous render".

## Diagnosis and fixes
1. The two useState calls come after `if (receipt === null) return null;`. Move BOTH useState lines to be the very first statements of the function, above `const receipt = transaction.receipt;`. Change nothing else.

## Context
React hooks must be called on every render, before any early return.

## Tests
packages/web/src/receipts.test.tsx: "transactions with receipts"

## Constraints
Do not read any file. Pass write_function the code (with its doc comment) without FACTORY marker lines.
