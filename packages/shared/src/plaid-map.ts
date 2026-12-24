// Turns Plaid's records into the app's. Pure functions; only types from schemas.ts, so no zod.
import type { Account, Category, Liability, Transaction } from "./schemas.ts";

/** An account as /accounts/get sends it (the fields used). */
export type PlaidAccount = {
  account_id: string;
  name?: string | null;
  type: string;
  subtype?: string | null;
  balances: {
    available?: number | null;
    current?: number | null;
    limit?: number | null;
    iso_currency_code?: string | null;
  };
};

/** A transaction as /transactions/sync sends it. A positive amount is money leaving the account. */
export type PlaidTransaction = {
  transaction_id: string;
  account_id: string;
  amount: number;
  iso_currency_code?: string | null;
  /** YYYY-MM-DD */
  date: string;
  authorized_date?: string | null;
  name: string;
  merchant_name?: string | null;
  pending: boolean;
  pending_transaction_id?: string | null;
  personal_finance_category?: { detailed?: string | null } | null;
};

type PaymentFields = {
  minimum_payment_amount?: number | null;
  next_payment_due_date?: string | null;
};

/** The `liabilities` object of /liabilities/get. */
export type PlaidLiabilities = {
  credit?:
    | (PaymentFields & {
        account_id: string | null;
        aprs?: { apr_type: string; apr_percentage?: number | null }[] | null;
      })[]
    | null;
  student?: (PaymentFields & { account_id: string | null; interest_rate_percentage?: number | null })[] | null;
  mortgage?:
    | {
        account_id: string | null;
        interest_rate?: { percentage?: number | null } | null;
        next_monthly_payment?: number | null;
        next_payment_due_date?: string | null;
      }[]
    | null;
};

// FACTORY:BEGIN to-cents
/**
 * Dollars to integer cents: Math.round(amount * 100), never -0 (return 0 instead).
 * Throws RangeError if the result is not a safe integer (also for NaN and infinities).
 */
export function toCents(amount: number): number {
  throw new Error("not implemented");
}
// FACTORY:END to-cents

// FACTORY:BEGIN map-account
/**
 * One Plaid account as the app's Account, or null when it is skipped.
 * type: "depository" with subtype "savings", "cd", "money market" or "hsa" is "savings"; every other
 * "depository" is "checking"; "credit" is "credit"; "loan" is "loan". Any other type: null.
 * balances.iso_currency_code other than "USD" (null or missing too): null.
 * balanceCents: for checking and savings, toCents(balances.current), else toCents(balances.available)
 * when current is null or missing; for credit and loan, toCents(-balances.current), so debt is
 * negative and an overpaid card is positive (available is never used). No usable balance: null.
 * creditLimitCents: only for "credit": toCents(balances.limit) when limit is a number >= 0, else null.
 * Every other type has null.
 * id is account_id; name is account.name, or "Account" if missing, null or blank after trim (a
 * non-blank name is kept as it is); institution is the argument. The result has exactly the keys of
 * Account (never mask or anything else).
 */
export function mapAccount(account: PlaidAccount, institution: string): Account | null {
  throw new Error("not implemented");
}
// FACTORY:END map-account

// FACTORY:BEGIN map-transaction
/**
 * One Plaid transaction as the app's Transaction, or null if iso_currency_code is not "USD".
 * id: transaction_id; accountId: account_id; amountCents: toCents(-amount); date: authorized_date,
 * else date; description: name; merchant: merchant_name trimmed, or null if missing, null or empty
 * after trim; pending: pending; pendingTransactionId: pending_transaction_id, or null if missing.
 * The result has exactly the keys of Transaction.
 */
export function mapTransaction(t: PlaidTransaction): Transaction | null {
  throw new Error("not implemented");
}
// FACTORY:END map-transaction

// FACTORY:BEGIN map-liabilities
/**
 * The debts in /liabilities/get as Liability[], in the order credit, student, mortgage. A null or
 * missing list is empty. An entry with a null account_id is skipped. The first entry per account_id
 * wins (across all three lists).
 * - credit: aprPercent is apr_percentage of the first aprs item whose apr_type is "purchase_apr";
 *   minimumPaymentCents from minimum_payment_amount.
 * - student: aprPercent from interest_rate_percentage; minimumPaymentCents from minimum_payment_amount.
 * - mortgage: aprPercent from interest_rate.percentage; minimumPaymentCents from next_monthly_payment.
 * All use next_payment_due_date for nextPaymentDueDate. A missing, null or negative number gives
 * null (cents are toCents of the amount); a missing or null date gives null. aprPercent is the
 * percentage as Plaid sends it (22.99 stays 22.99).
 */
export function mapLiabilities(liabilities: PlaidLiabilities): Liability[] {
  throw new Error("not implemented");
}
// FACTORY:END map-liabilities

// FACTORY:BEGIN move-category
/**
 * The category of a move between accounts, from personal_finance_category.detailed, else null.
 * "LOAN_PAYMENTS_CREDIT_CARD_PAYMENT": "card_payment". Any other value starting "LOAN_PAYMENTS_":
 * "loan_payment". Exactly "TRANSFER_IN_ACCOUNT_TRANSFER", "TRANSFER_IN_SAVINGS",
 * "TRANSFER_OUT_ACCOUNT_TRANSFER" or "TRANSFER_OUT_SAVINGS": "transfer". Everything else, and
 * null: null.
 */
export function moveCategory(detailed: string | null): Category | null {
  throw new Error("not implemented");
}
// FACTORY:END move-category
