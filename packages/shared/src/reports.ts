// The finished numbers behind the read tools. Pure functions; no zod at run time.
// Every money value is a string from formatCents, summed in integer cents first. Text from banks
// and merchants is cleaned with cleanBankText and appears only inside an `untrusted` object.
import type { CashFlowInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
import { cleanBankText } from "./bank-text.ts";
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import { formatCents } from "./money.ts";
import type { Account, Category, Label, Transaction } from "./schemas.ts";

export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };

/** An input that is well formed but names something that doesn't exist. */
export class ReportInputError extends Error {
  override name = "ReportInputError";
}

export type Totals = { in: string; out: string; net: string };

export type AccountsReport = {
  totals: { cash: string; owed: string; net: string };
  transactionDates: { from: string; to: string } | null;
  accounts: {
    id: string;
    type: Account["type"];
    balance: string;
    creditLimit: string | null;
    untrusted: { name: string; institution: string };
  }[];
};

export type TransactionRow = {
  id: string;
  date: string;
  accountId: string;
  amount: string;
  category: Category | null;
  pending: boolean;
  untrusted: { merchant: string | null; description: string };
};

export type TransactionsReport = {
  total: number;
  totals: Totals;
  nextOffset: number | null;
  transactions: TransactionRow[];
};

export type CashFlowReport = {
  totals: Totals;
  earlierMonths: number;
  months: ({ month: string } & Totals)[];
};

/** A group has `category` or `untrusted`, never both. */
export type Group = {
  category?: Category | null;
  untrusted?: { merchant: string | null };
  amount: string;
  share: string | null;
  count: number;
};

export type Side = { groups: Group[]; rest: { groups: number; count: number; amount: string } | null };

export type MoneyFlowReport = {
  period: { from: string; to: string } | null;
  totals: Totals;
  comesFrom: Side;
  goesTo: Side;
};

/** One group before formatting: its name (a category or cleaned merchant), sum and size. */
export type GroupSum = { name: string | null; cents: number; count: number };

// FACTORY:BEGIN label-of
/**
 * The category of labels[id] if Object.hasOwn(labels, id), else null. So an id such as
 * "constructor" is safe.
 */
function labelOf(labels: Record<string, Label>, id: string): Category | null {
  throw new Error("not implemented");
}
// FACTORY:END label-of

// FACTORY:BEGIN clean-merchant
/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
function cleanMerchant(merchant: string | null): string | null {
  throw new Error("not implemented");
}
// FACTORY:END clean-merchant

// FACTORY:BEGIN format-totals
/** { in, out, net } as formatCents strings, where net is inCents - outCents. */
function formatTotals(inCents: number, outCents: number): Totals {
  throw new Error("not implemented");
}
// FACTORY:END format-totals

// FACTORY:BEGIN accounts-report
/**
 * Balances of every account, in the given order.
 * totals: cash sums the balanceCents of checking and savings accounts; owed is minus the sum of
 * the balanceCents of credit and loan accounts (so a debt is positive); net = cash - owed.
 * transactionDates: the earliest and latest transaction date (the transactions may be in any
 * order), or null if there are no transactions.
 * Each account: { id, type, balance, creditLimit (null if creditLimitCents is null),
 * untrusted: { name, institution } }, with name and institution passed through cleanBankText.
 * Empty data: zero totals ("$0.00"), null, []. Changes none of its inputs.
 */
export function accountsReport(data: DataSet): AccountsReport {
  throw new Error("not implemented");
}
// FACTORY:END accounts-report

// FACTORY:BEGIN matches-search
/**
 * True if every whitespace-separated word of `search` appears, ignoring case (toLowerCase), in
 * `merchant` or in `description` (each word may be in either one). Words are plain text, never
 * patterns. A search that is empty or all whitespace matches everything.
 */
function matchesSearch(search: string, merchant: string | null, description: string): boolean {
  throw new Error("not implemented");
}
// FACTORY:END matches-search

// FACTORY:BEGIN transactions-report
/**
 * One page of the matching transactions, newest first: `date` then `id`, both descending (plain
 * string comparison with < and >, not localeCompare).
 * Filters combine with AND, each applied only when given: date >= input.from; date <= input.to;
 * accountId === input.accountId; input.category against labelOf (where "unlabeled" means null);
 * matchesSearch(input.search, cleanMerchant(merchant), cleanBankText(description)).
 * An input.accountId that is not the id of an account in data.accounts throws
 * ReportInputError("No account has that id").
 * total and totals cover ALL matches, not just the page; totals sums flowOf(type of the
 * transaction's account, amountCents, labelOf(...)) over them. The page is the matches from
 * input.offset, at most input.limit; an offset past the end gives no rows. nextOffset is
 * offset + limit if more matches remain after the page, else null.
 * Each row: { id, date, accountId, amount (formatCents), category (labelOf), pending,
 * untrusted: { merchant: cleanMerchant(merchant), description: cleanBankText(description) } }.
 * Changes none of its inputs.
 */
export function transactionsReport(data: DataSet, input: TransactionsInput): TransactionsReport {
  throw new Error("not implemented");
}
// FACTORY:END transactions-report

// FACTORY:BEGIN cash-flow-report
/**
 * Money in and out by month. Takes monthlyCashFlow(accounts, transactions, labels) (newest
 * first), drops months after input.toMonth (if given), and keeps the newest input.months.
 * totals covers the months returned; earlierMonths counts the older ones left out.
 * Each month: { month, in, out, net } with formatCents strings. No data: zero totals, 0, [].
 */
export function cashFlowReport(data: DataSet, input: CashFlowInput): CashFlowReport {
  throw new Error("not implemented");
}
// FACTORY:END cash-flow-report

// FACTORY:BEGIN build-side
/**
 * Turns one side's group sums into a Side. `key` says which field each listed group carries:
 * "category" gives { category: name, ... } (name is a Category or null), "merchant" gives
 * { untrusted: { merchant: name }, ... }. A group never has both fields.
 * Order: cents descending; equal cents by name ascending (plain < and >), with a null name
 * after every string. At most `limit` groups are listed; rest is
 * { groups: how many are left, count: sum of their counts, amount: formatCents of their summed
 * cents }, or null if none are left.
 * share is the group's percentage of the side's total (the sum of ALL groups' cents) with one
 * decimal, like "12.3%", or null if that total is zero or negative. Never "-0.0%".
 * amount is formatCents(cents). Does not change `sums`.
 */
function buildSide(sums: GroupSum[], key: "category" | "merchant", limit: number): Side {
  throw new Error("not implemented");
}
// FACTORY:END build-side

// FACTORY:BEGIN money-flow-report
/**
 * Where money comes from and goes. Uses the transactions with input.from <= date <= input.to
 * (each bound only when given). For each: flowOf(account type, amountCents, labelOf(...)).
 * period: the first and last date among the transactions in that range (those that contribute
 * nothing included), or null if there are none.
 * comesFrom: transactions with inCents !== 0, summing inCents, ALWAYS grouped by
 * cleanMerchant(merchant). goesTo: transactions with outCents !== 0, summing outCents (refunds
 * are negative), grouped by input.groupBy: labelOf(...) for "category", cleanMerchant(merchant)
 * for "merchant". Transactions without a merchant form one null group, and so do unlabeled ones
 * when grouping by category. A zero contribution is skipped entirely (not counted).
 * Group by exact name using a Map (names are bank text, so never use a plain object's keys).
 * Each side is buildSide(sums, "category" or "merchant", input.limit).
 * totals: in is the sum of comesFrom, out the sum of goesTo (all groups), net their difference.
 * Changes none of its inputs.
 */
export function moneyFlowReport(data: DataSet, input: MoneyFlowInput): MoneyFlowReport {
  throw new Error("not implemented");
}
// FACTORY:END money-flow-report
