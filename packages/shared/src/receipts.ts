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
  const receiptDay = dayNumber(receipt.date);
  const minDay = receiptDay - DAYS_BEFORE;
  const maxDay = receiptDay + DAYS_AFTER;

  return bank
    .filter((tx) => {
      if (tx.amountCents !== -receipt.amountCents) return false;
      const txDay = dayNumber(tx.date);
      if (txDay < minDay || txDay > maxDay) return false;
      if (taken.has(tx.id)) return false;
      if (receipt.declinedIds.includes(tx.id)) return false;
      if (tx.pendingTransactionId !== null && receipt.declinedIds.includes(tx.pendingTransactionId)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.date < b.date) return -1;
      if (a.date > b.date) return 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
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
  let current = receipts.map((r) => ({ ...r }));

  const bankById = new Map<string, Transaction>();
  for (const tx of bank) {
    bankById.set(tx.id, tx);
  }

  for (const r of current) {
    if (r.status !== "attached" || !r.transactionId) continue;
    if (bankById.has(r.transactionId)) continue;

    let foundPending = false;
    let newTxId: string | null = null;

    for (const btx of bank) {
      if (btx.pendingTransactionId === r.transactionId) {
        const isTaken = current.some((other) => other.transactionId === btx.id);
        if (!isTaken) {
          foundPending = true;
          newTxId = btx.id;
          break;
        }
      }
    }

    if (foundPending && newTxId) {
      r.transactionId = newTxId;
    } else {
      r.status = "open";
      r.transactionId = null;
    }
  }

  let changed = true;
  while (changed) {
    changed = false;

    const taken = new Set<string>();
    for (const r of current) {
      if (r.status === "attached" && r.transactionId) {
        taken.add(r.transactionId);
      }
    }

    for (const wanted of ["approved", "open"] as const) {
      for (const r of current) {
        if (r.status === "rejected") continue;
        if (r.status !== wanted) continue;

        const candidates = candidatesFor(r, bank, taken);

        if (candidates.length === 1) {
          const newTxId = candidates[0]!.id;
          r.status = "attached";
          r.transactionId = newTxId;
          taken.add(newTxId);
          changed = true;
        } else if (candidates.length >= 2 && wanted === "approved") {
          r.status = "open";
          r.transactionId = null;
          changed = true;
        }
      }
    }
  }

  return current;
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
  const result: Record<string, Label> = { ...labels };

  for (const receipt of receipts) {
    const key = EMAIL_EXPENSE_PREFIX + receipt.id;
    if (!Object.hasOwn(labels, key)) continue;

    const label = labels[key]!;

    if (receipt.status === "rejected") {
      delete result[key];
    } else if (receipt.status === "attached") {
      const newKey = receipt.transactionId;
      if (newKey) {
        if (!Object.hasOwn(result, newKey)) {
          result[newKey] = label;
        } else {
          const existing = result[newKey]!;
          if (existing.setBy === "agent" && label.setBy === "user") {
            result[newKey] = label;
          }
        }
      }
      delete result[key];
    }
    // "open" or "approved": keep the old key (already in result from initial copy)
  }

  return result;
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
  return receipts
    .filter((r) => r.status === "approved")
    .map((r) => ({
      id: EMAIL_EXPENSE_PREFIX + r.id,
      accountId: EMAIL_ACCOUNT_ID,
      date: r.date,
      amountCents: -r.amountCents,
      description: "Email receipt",
      merchant: r.merchant,
      pending: false,
      pendingTransactionId: null,
    }));
}
// FACTORY:END receipt-transactions

// FACTORY:BEGIN possible-duplicate
/**
 * True if another receipt (a different id) in `receipts` that is not "rejected" has the same
 * amountCents and a date at most 10 days before or after (dayNumber).
 */
export function possibleDuplicate(receipt: Receipt, receipts: Receipt[]): boolean {
  const receiptDay = dayNumber(receipt.date);
  const minDay = receiptDay - 10;
  const maxDay = receiptDay + 10;

  for (const other of receipts) {
    if (other.id === receipt.id) continue;
    if (other.status === "rejected") continue;
    if (other.amountCents !== receipt.amountCents) continue;

    const otherDay = dayNumber(other.date);
    if (otherDay >= minDay && otherDay <= maxDay) {
      return true;
    }
  }

  return false;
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
  // Find the earliest and newest dates among non-email-expense transactions
  let earliest: string | null = null;
  let newest: string | null = null;

  for (const tx of data.transactions) {
    if (tx.accountId === EMAIL_ACCOUNT_ID) continue;

    if (earliest === null || tx.date < earliest) {
      earliest = tx.date;
    }
    if (newest === null || tx.date > newest) {
      newest = tx.date;
    }
  }

  // If no bank transactions, filter out all email expenses
  const filteredTransactions = data.transactions.filter((tx) => {
    if (tx.accountId === EMAIL_ACCOUNT_ID) {
      // Email expense: keep only if within bank dates
      if (earliest === null || newest === null) {
        return false;
      }
      return tx.date >= earliest && tx.date <= newest;
    }
    return true;
  });

  return {
    accounts: data.accounts,
    transactions: filteredTransactions,
    labels: data.labels,
  };
}
// FACTORY:END within-bank-dates
