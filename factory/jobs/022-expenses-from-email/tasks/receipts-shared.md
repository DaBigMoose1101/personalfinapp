target: packages/shared/src/receipts.ts
markers: candidates-for, settle-receipts, settle-labels, receipt-transactions, possible-duplicate, within-bank-dates

## Functions
```ts
/**
 * The bank transactions this receipt could belong to: amountCents === -receipt.amountCents, dated
 * from DAYS_BEFORE days before to DAYS_AFTER days after receipt.date (both inclusive, compare with
 * dayNumber), id not in `taken`, and neither id nor pendingTransactionId in receipt.declinedIds.
 * Pending transactions and transfers count. A new array sorted by date, then id (plain <).
 */
export function candidatesFor(receipt: Receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[] {
  throw new Error("not implemented");
}

/**
 * Brings the receipts up to date with the bank transactions. A new array in the same order, with
 * changed receipts copied (inputs are never mutated). Running it again on its result changes
 * nothing.
 * 1. An "attached" receipt whose transactionId is no bank transaction's id: if a bank transaction
 *    has pendingTransactionId equal to it, and no receipt has that transaction's id as
 *    transactionId, the receipt moves there (stays "attached"); else it becomes "open" with
 *    transactionId null.
 * 2. Repeat until a whole pass changes nothing: first the "approved" receipts in array order, then
 *    the "open" ones in array order. For each, taken = the transactionIds of all attached receipts
 *    at that moment, and candidates = candidatesFor(receipt, bank, taken):
 *    exactly one: status "attached", transactionId its id;
 *    two or more and the receipt is "approved": status "open";
 *    otherwise unchanged.
 * "rejected" receipts are never changed.
 */
export function settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[] {
  throw new Error("not implemented");
}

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
