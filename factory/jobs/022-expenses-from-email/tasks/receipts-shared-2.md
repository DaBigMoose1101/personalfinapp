target: packages/shared/src/receipts.ts
markers: settle-labels, receipt-transactions, possible-duplicate, within-bank-dates

## Functions
```ts
/**
 * Moves the labels of email expenses to where their receipts went. Returns a new record (inputs
 * unchanged). For each receipt with a label under EMAIL_EXPENSE_PREFIX + receipt.id:
 * - "attached": the label moves to receipt.transactionId if that id has no label, or has a label
 *   with setBy "agent" and this one has setBy "user"; a user's label there is never replaced.
 *   The old key is removed either way;
 * - "rejected": remove it;
 * - "open" or "approved": keep it.
 * All other labels stay. Look keys up with Object.hasOwn (ids such as "constructor" are safe).
 */
export function settleLabels(labels: Record<string, Label>, receipts: Receipt[]): Record<string, Label> {
  throw new Error("not implemented");
}

/**
 * One transaction per "approved" receipt, in array order, with exactly: { id:
 * EMAIL_EXPENSE_PREFIX + receipt.id, accountId: EMAIL_ACCOUNT_ID, date: receipt.date,
 * amountCents: -receipt.amountCents, description: "Email receipt", merchant: receipt.merchant,
 * pending: false, pendingTransactionId: null }.
 */
export function receiptTransactions(receipts: Receipt[]): Transaction[] {
  throw new Error("not implemented");
}

/**
 * True if another receipt (a different id) in `receipts` that is not "rejected" has the same
 * amountCents and a date at most 10 days before or after (dayNumber).
 */
export function possibleDuplicate(receipt: Receipt, receipts: Receipt[]): boolean {
  throw new Error("not implemented");
}

/**
 * For the reports that treat the newest transaction as "today". A copy of `data` whose
 * transactions, in their order, leave out the email expenses (accountId EMAIL_ACCOUNT_ID) dated
 * before the earliest or after the newest date of the other (bank) transactions; with no bank
 * transaction, every email expense is left out. accounts and labels are passed on as they are.
 */
export function withinBankDates(data: DataSet): DataSet {
  throw new Error("not implemented");
}

```
## Context
Receipt, Transaction, Label: packages/shared/src/schemas.ts (search receiptSchema). dayNumber(date): packages/shared/src/forecast.ts. DataSet: packages/shared/src/reports.ts:16.

## Tests
packages/shared/src/receipts.test.ts: the describe block named after each function.

## Constraints
Use only what the file already imports. No new top-level functions, constants or imports: helpers go inside your function. No `any`. tsconfig has noUncheckedIndexedAccess.
