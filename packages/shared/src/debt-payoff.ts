// Two ways to pay off cards and loans, compared: highest rate first and smallest balance first.
// Pure functions: integer cents, no clock, no zod at run time, inputs never changed.
import { cleanBankText } from "./bank-text.ts";
import type { Account, DebtInputs, Liability, Transaction } from "./schemas.ts";

/** A card or loan with money owed, and its terms (null when neither lender nor user gave one). */
export type Debt = {
  accountId: string;
  name: string;
  owedCents: number;
  aprPercent: number | null;
  minimumCents: number | null;
  /** Whether the lender supplied the rate. */
  lenderApr: boolean;
  /** Whether the lender supplied the minimum payment. */
  lenderMinimum: boolean;
};

/** A debt with both terms known, so it can be simulated. */
export type KnownDebt = Debt & { aprPercent: number; minimumCents: number };

export type PayoffOrder = "highestRate" | "smallestBalance";

export type PayoffPlan = {
  months: number;
  payoffMonth: string | null;
  interestCents: number;
  paidCents: number;
  firstPaidMonths: number;
  debts: { accountId: string; name: string; months: number; payoffMonth: string | null; interestCents: number }[];
};

export type DebtPayoff = {
  asOf: string | null;
  extraCents: number;
  monthlyCents: number;
  debts: Debt[];
  highestRate: PayoffPlan | null;
  smallestBalance: PayoffPlan | null;
  assumptions: string[];
};

/** No plan runs longer than 50 years. */
const MAX_MONTHS = 600;
/** A balance above $100,000,000.00 ends the simulation: it is running away. */
const MAX_BALANCE_CENTS = 10_000_000_000;

const ASSUMPTIONS: readonly string[] = [
  "Assumes no new purchases or fees on these accounts, including cards you pay in full each month.",
  "Assumes rates and minimum payments stay as they are now. Card minimums usually fall as the balance does.",
  "Adds interest once a month, before that month's payment, starting the month after your newest transaction.",
  "When a debt is paid off, its payment moves to the next debt in the order.",
  "Doesn't check that your income covers the payments.",
];

// FACTORY:BEGIN list-debts
/**
 * The accounts of type "credit" or "loan" with balanceCents < 0, in account order (zero and
 * positive balances, checking and savings are left out). Each: accountId = account id, name =
 * cleanBankText(account.name), owedCents = -balanceCents. Each of aprPercent and minimumCents,
 * separately, is the lender's (the `liabilities` entry with this accountId; its aprPercent /
 * minimumPaymentCents) if that is not null, else the user's (the `inputs.terms` entry with this
 * accountId) if not null, else null. A lender value of 0 counts as supplied (use ??, never ||).
 * lenderApr / lenderMinimum say whether the lender supplied that value. Entries for other
 * accounts are ignored. Changes no input.
 */
export function listDebts(accounts: Account[], liabilities: Liability[], inputs: DebtInputs): Debt[] {
  throw new Error("not implemented");
}
// FACTORY:END list-debts

// FACTORY:BEGIN order-debts
/**
 * A new array of `debts` in target order (the argument is not sorted in place).
 * "highestRate": aprPercent descending, then owedCents ascending, then accountId ascending.
 * "smallestBalance": owedCents ascending, then aprPercent descending, then accountId ascending.
 * accountId is compared with plain < and >, never localeCompare.
 */
export function orderDebts(debts: KnownDebt[], order: PayoffOrder): KnownDebt[] {
  throw new Error("not implemented");
}
// FACTORY:END order-debts

// FACTORY:BEGIN payoff-month
/**
 * The month "YYYY-MM" that is `months` months (1 to 600) after the month of the date `asOf`
 * ("YYYY-MM-DD"): ("2026-12-22", 6) gives "2027-06", ("2026-01-31", 1) gives "2026-02",
 * ("2026-11-05", 1) gives "2026-12". Null when asOf is null. Integer arithmetic on the year and
 * month only; no Date and no clock.
 */
export function payoffMonth(asOf: string | null, months: number): string | null {
  throw new Error("not implemented");
}
// FACTORY:END payoff-month

// FACTORY:BEGIN simulate-plan
/**
 * Pays off `ordered` (already in target order, every owedCents > 0) with `monthlyCents` a month
 * in total, month by month from month 1:
 *   a. for every unpaid debt (balance > 0): if its balance > MAX_BALANCE_CENTS, return null
 *      (check before computing interest). Then add the interest
 *      Math.floor((balance * rate + 600_000) / 1_200_000), where rate = Math.round(aprPercent * 1000);
 *   b. every unpaid debt is paid Math.min(minimumCents, balance);
 *   c. what remains of monthlyCents after step b goes to the unpaid debts in target order, each
 *      Math.min(remaining, balance).
 * A debt's months is the month its balance reaches 0.
 * Returns null if `ordered` is empty or any debt is still unpaid after month MAX_MONTHS (600).
 * Otherwise: months is the largest and firstPaidMonths the smallest of the debts' months;
 * interestCents is all interest added; paidCents is the sum of owedCents plus interestCents;
 * payoffMonth is payoffMonth(asOf, months); debts has one { accountId, name, months,
 * payoffMonth: payoffMonth(asOf, its months), interestCents (its own) } per debt, in the order
 * of `ordered`. Changes no input (keep balances in a separate array). Never throws, also for a
 * huge aprPercent such as 1e9.
 */
export function simulatePlan(ordered: KnownDebt[], monthlyCents: number, asOf: string | null): PayoffPlan | null {
  throw new Error("not implemented");
}
// FACTORY:END simulate-plan

// FACTORY:BEGIN debt-payoff
/**
 * The whole comparison.
 * - asOf: the newest (largest, plain string comparison) transaction date, or null.
 * - debts: listDebts(accounts, liabilities, inputs), all of them.
 * - A debt is included when aprPercent and minimumCents are both not null (0 counts as known).
 * - extraCents: inputs.extraCents. monthlyCents: the sum of the included debts' minimumCents
 *   plus extraCents, or 0 when no debt is included.
 * - highestRate / smallestBalance: simulatePlan(orderDebts(included, <that name>), monthlyCents, asOf).
 * - assumptions: a copy of ASSUMPTIONS (always, also with no debts).
 * Changes no input.
 */
export function debtPayoff(
  accounts: Account[],
  transactions: Transaction[],
  liabilities: Liability[],
  inputs: DebtInputs,
): DebtPayoff {
  throw new Error("not implemented");
}
// FACTORY:END debt-payoff
