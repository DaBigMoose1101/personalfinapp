// Matching email receipts to bank transactions. Pure functions; no zod reaches the web bundle
// (only types come from schemas.ts). Every function leaves its inputs unchanged.
import { dayNumber } from "./forecast.ts";
import type { DataSet } from "./reports.ts";
import type { Label, Receipt, Transaction } from "./schemas.ts";

/** A receipt matches a transaction dated at most this many days before it... */
export const DAYS_BEFORE = 5;
/** ...and at most this many days after it. */
export const DAYS_AFTER = 10;
/** The accountId of the transactions made from approved receipts. No account has it. */
export const EMAIL_ACCOUNT_ID = "email-receipts";
/** A receipt's transaction and label id is this followed by the receipt's id. */
export const EMAIL_EXPENSE_PREFIX = "email-expense-";
/** How many receipts may be open at once. */
export const MAX_OPEN_RECEIPTS = 100;

// FACTORY:BEGIN candidates-for
/**
 * The bank transactions this receipt could belong to: amountCents === -receipt.amountCents, dated
 * from DAYS_BEFORE days before to DAYS_AFTER days after receipt.date (both inclusive, compare with
 * dayNumber), id not in `taken`, and neither id nor pendingTransactionId in receipt.declinedIds.
 * Pending transactions and transfers count. A new array sorted by date, then id (plain <).
 */
export function candidatesFor(receipt: Receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[] {
  throw new Error("not implemented");
}
// FACTORY:END candidates-for

// FACTORY:BEGIN settle-receipts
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
// FACTORY:END settle-receipts

// FACTORY:BEGIN settle-labels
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
// FACTORY:END settle-labels

// FACTORY:BEGIN receipt-transactions
/**
 * One transaction per "approved" receipt, in array order, with exactly: { id:
 * EMAIL_EXPENSE_PREFIX + receipt.id, accountId: EMAIL_ACCOUNT_ID, date: receipt.date,
 * amountCents: -receipt.amountCents, description: "Email receipt", merchant: receipt.merchant,
 * pending: false, pendingTransactionId: null }.
 */
export function receiptTransactions(receipts: Receipt[]): Transaction[] {
  throw new Error("not implemented");
}
// FACTORY:END receipt-transactions

// FACTORY:BEGIN possible-duplicate
/**
 * True if another receipt (a different id) in `receipts` that is not "rejected" has the same
 * amountCents and a date at most 10 days before or after (dayNumber).
 */
export function possibleDuplicate(receipt: Receipt, receipts: Receipt[]): boolean {
  throw new Error("not implemented");
}
// FACTORY:END possible-duplicate

// FACTORY:BEGIN within-bank-dates
/**
 * For the reports that treat the newest transaction as "today". A copy of `data` whose
 * transactions, in their order, leave out the email expenses (accountId EMAIL_ACCOUNT_ID) dated
 * before the earliest or after the newest date of the other (bank) transactions; with no bank
 * transaction, every email expense is left out. accounts and labels are passed on as they are.
 */
export function withinBankDates(data: DataSet): DataSet {
  throw new Error("not implemented");
}
// FACTORY:END within-bank-dates
