// What GET /api/overview replies with. Types only.
import type { MonthlyCashFlow } from "./cash-flow.ts";
import type { MonthlySpending } from "./reports.ts";
import type { Account, Category, Transaction } from "./schemas.ts";

export type OverviewTransaction = Transaction & { category: Category | null };

/** An approved rule, with how many transactions have its merchant. */
export type OverviewRule = { merchant: string; category: Category; matching: number };

/** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };

export interface Overview {
  accounts: Account[];
  transactions: OverviewTransaction[];
  cashFlow: MonthlyCashFlow[];
  /** The user's own categories, in the order they were created. */
  categories: Category[];
  spending: MonthlySpending[];
  /** Sorted by merchant (plain <). */
  rules: OverviewRule[];
  /** Sorted by merchant (plain <). */
  ruleProposals: OverviewRuleProposal[];
}
