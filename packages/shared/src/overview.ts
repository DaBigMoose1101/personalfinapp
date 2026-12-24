// What GET /api/overview replies with. Types only.
import type { MonthlyCashFlow } from "./cash-flow.ts";
import type { ChartData } from "./charts.ts";
import type { MonthlySpending } from "./reports.ts";
import type { Account, Category, ChartSpec, Transaction } from "./schemas.ts";

export type OverviewTransaction = Transaction & { category: Category | null };

/** An approved rule, with how many transactions have its merchant. */
export type OverviewRule = { merchant: string; category: Category; matching: number };

/** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };

/** A saved chart with its numbers. */
export type OverviewChart = { id: string; spec: ChartSpec; data: ChartData };

export interface Overview {
  /** Goes up with every change the app makes; see GET /api/revision. */
  revision: number;
  /** Which data set this is. */
  dataSet: "sample" | "sandbox";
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
  /** Sorted by title, then id (plain <). */
  charts: OverviewChart[];
}
