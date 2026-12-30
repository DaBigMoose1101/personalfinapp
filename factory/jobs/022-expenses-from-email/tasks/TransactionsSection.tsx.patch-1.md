target: packages/web/src/TransactionsSection.tsx
markers: receipt-note

## Functions (current code)
```ts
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
          ? <>From the email "{subject}"</>
          : <>Receipt: {merchant}, {formatDay(transaction.date)}, "{subject}"</>}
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
Expected the text `Receipt: <img src=x>, Mar 10, 2026, "<b>Hi</b>"` (receipt.date is Mar 10, the transaction's date is Mar 11).

## Diagnosis and fixes
1. It shows formatDay(transaction.date). It must show formatDay(receipt.date).
2. Build each paragraph as ONE template string inside { } instead of JSX fragments, e.g. {`Receipt: ${merchant}, ${formatDay(receiptDate)}, "${subject}"`}, and the same for `From the email "${subject}"`.

## Context
formatDay is imported.

## Tests
packages/web/src/receipts.test.tsx: "transactions with receipts"

## Constraints
Do not read any file. No new top-level functions or imports. No `any`. Pass the code without FACTORY marker lines.
