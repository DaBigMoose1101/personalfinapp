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
  const result: Debt[] = [];
  for (const account of accounts) {
    if (account.type !== "credit" && account.type !== "loan") continue;
    if (account.balanceCents >= 0) continue;
    const liab = liabilities.find((l) => l.accountId === account.id);
    const term = inputs.terms.find((t) => t.accountId === account.id);
    const rawApr = liab?.aprPercent ?? null;
    const userApr = term?.aprPercent ?? null;
    const aprPercent = rawApr !== null ? rawApr : userApr;
    const lenderApr = rawApr !== null;
    const rawMin = liab?.minimumPaymentCents ?? null;
    const userMin = term?.minimumPaymentCents ?? null;
    const minimumCents = rawMin !== null ? rawMin : userMin;
    const lenderMinimum = rawMin !== null;
    result.push({
      accountId: account.id,
      name: cleanBankText(account.name),
      owedCents: -account.balanceCents,
      aprPercent,
      minimumCents,
      lenderApr,
      lenderMinimum,
    });
  }
  return result;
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
  const copy = debts.slice();
  copy.sort((a, b) => {
    if (order === "highestRate") {
      if (b.aprPercent !== a.aprPercent) return b.aprPercent - a.aprPercent;
      if (a.owedCents !== b.owedCents) return a.owedCents - b.owedCents;
      return a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0;
    }
    // smallestBalance
    if (a.owedCents !== b.owedCents) return a.owedCents - b.owedCents;
    if (b.aprPercent !== a.aprPercent) return b.aprPercent - a.aprPercent;
    return a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0;
  });
  return copy;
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
  if (asOf === null) return null;
  const year = Number(asOf.slice(0, 4));
  const month = Number(asOf.slice(5, 7));
  const totalMonths = (year - 1) * 12 + (month - 1) + months;
  const newYear = Math.floor(totalMonths / 12) + 1;
  const newMonth = (totalMonths % 12) + 1;
  return `${newYear}-${String(newMonth).padStart(2, "0")}`;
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
  if (ordered.length === 0) return null;
  const balances = ordered.map((d) => d.owedCents);
  const debtInterest: number[] = new Array(ordered.length).fill(0);
  const monthsArr: number[] = new Array(ordered.length).fill(0);
  let totalInterest = 0;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    // Step a: check balances and add interest
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        if (balances[i]! > MAX_BALANCE_CENTS) return null;
        const rate = Math.round(ordered[i]!.aprPercent * 1000);
        const interest = Math.floor((balances[i]! * rate + 600_000) / 1_200_000);
        debtInterest[i]! += interest;
        totalInterest += interest;
        balances[i]! += interest;
      }
    }
    // Step b: minimum payments
    let remaining = monthlyCents;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        const pay = Math.min(ordered[i]!.minimumCents, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Step c: extra payments in target order
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0 && remaining > 0) {
        const pay = Math.min(remaining, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Check if all paid off
    let allPaid = true;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        allPaid = false;
        break;
      }
    }
    if (allPaid) break;
  }
  // Check if any debt is still unpaid after MAX_MONTHS
  for (let i = 0; i < ordered.length; i++) {
    if (balances[i]! > 0) return null;
  }
  const months = Math.max(...monthsArr);
  const firstPaidMonths = Math.min(...monthsArr);
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i]!,
    payoffMonth: payoffMonth(asOf, monthsArr[i]!),
    interestCents: debtInterest[i]!,
  }));
  return {
    months,
    payoffMonth: payoffMonth(asOf, months),
    interestCents: totalInterest,
    paidCents: ordered.reduce((s, d) => s + d.owedCents, 0) + totalInterest,
    firstPaidMonths,
    debts,
  };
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
  const asOf = transactions.length > 0
    ? transactions.reduce((max, t) => (t.date > max ? t.date : max), transactions[0]!.date)
    : null;
  const allDebts = listDebts(accounts, liabilities, inputs);
  const included = allDebts.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null);
  const extraCents = inputs.extraCents;
  const monthlyCents = included.length > 0
    ? included.reduce((s, d) => s + d.minimumCents!, 0) + extraCents
    : 0;
  return {
    asOf,
    extraCents,
    monthlyCents,
    debts: allDebts,
    highestRate: monthlyCents > 0 ? simulatePlan(orderDebts(included, "highestRate"), monthlyCents, asOf) : null,
    smallestBalance: monthlyCents > 0 ? simulatePlan(orderDebts(included, "smallestBalance"), monthlyCents, asOf) : null,
    assumptions: ASSUMPTIONS.slice(),
  };
}
// FACTORY:END debt-payoff
