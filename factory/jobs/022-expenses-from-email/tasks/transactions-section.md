target: packages/web/src/TransactionsSection.tsx
markers: receipt-note

## Functions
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
  throw new Error("not implemented");
}

```
## Context
EMAIL_ACCOUNT_ID and formatDay are imported. OverviewTransaction.receipt: packages/shared/src/overview.ts (OverviewReceiptRef). Change: packages/web/src/changes.ts.

## Tests
packages/web/src/receipts.test.tsx: "transactions with receipts".

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess. React text only, no inline styles.
