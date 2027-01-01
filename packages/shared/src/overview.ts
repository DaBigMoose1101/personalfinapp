// What GET /api/overview replies with. Types only.
import type { MonthlyCashFlow } from "./cash-flow.ts";
import type { ChartData } from "./charts.ts";
import type { CostCuts } from "./cost-cuts.ts";
import type { DebtPayoff } from "./debt-payoff.ts";
import type { MetricResult } from "./metrics.ts";
import type { CashForecast } from "./forecast.ts";
import type { MonthlySpending } from "./reports.ts";
import type { SpendingLimitResult } from "./spending-limit.ts";
import type { WeeklyBudget } from "./weekly-budget.ts";
import type { Account, Category, ChartSpec, MetricSpec, Transaction } from "./schemas.ts";

/** The email receipt behind a transaction. */
export type OverviewReceiptRef = { id: string; merchant: string; date: string; subject: string };
export type OverviewTransaction = Transaction & { category: Category | null; receipt: OverviewReceiptRef | null };

/** A receipt that matches no transaction: an expense only if the user approves it. */
export type OverviewReceiptSuggestion = {
  id: string;
  merchant: string;
  amountCents: number;
  date: string;
  subject: string;
  receivedAt: string;
  mentionsRefund: boolean;
  possibleDuplicate: boolean;
};
/** A receipt that matches several transactions: the user says which. */
export type OverviewReceiptChoice = OverviewReceiptSuggestion & { candidateIds: string[] };

/** An approved rule, with how many transactions have its merchant. */
export type OverviewRule = { merchant: string; category: Category; matching: number };

/** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };

/** An approved monthly budget; `spentCents` is for the newest month with data. */
export type OverviewBudget = { category: Category; limitCents: number; spentCents: number };
/** An approved savings goal. */
export type OverviewGoal = { name: string; targetCents: number; targetDate: string | null };
/** A suggested budget; `currentLimitCents` is the limit approval would replace, or null. */
export type OverviewBudgetProposal = OverviewBudget & { id: string; currentLimitCents: number | null };
/** A suggested goal; `current` is the goal approval would replace, or null. */
export type OverviewGoalProposal = OverviewGoal & {
  id: string;
  current: { targetCents: number; targetDate: string | null } | null;
};

/** A saved chart with its numbers. */
export type OverviewChart = { id: string; spec: ChartSpec; data: ChartData };

/** A saved metric with its result. */
export type OverviewMetric = { id: string; spec: MetricSpec; result: MetricResult };
/** A suggested metric; `replaces` says a saved metric has its name. */
export type OverviewMetricProposal = OverviewMetric & { replaces: boolean };

export interface Overview {
  /** Goes up with every change the app makes; see GET /api/revision. */
  revision: number;
  /** Which data set this is. */
  dataSet: "sample" | "sandbox" | "production";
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
  /** Sorted by category (plain <). */
  budgets: OverviewBudget[];
  /** Sorted by name (plain <). */
  goals: OverviewGoal[];
  /** Sorted by category (plain <). */
  budgetProposals: OverviewBudgetProposal[];
  /** Sorted by name (plain <). */
  goalProposals: OverviewGoalProposal[];
  /** Sorted by name, then id (plain <). */
  metrics: OverviewMetric[];
  /** Sorted by name, then id (plain <). */
  metricProposals: OverviewMetricProposal[];
  /** Recurring items and the forecast, from the effective labels. */
  forecast: CashForecast;
  /** What is left to spend until the end of the month, from the same data as `forecast`. */
  spendingLimit: SpendingLimitResult;
  /** This week's budget, from the same data as `spendingLimit` and the computer's date. */
  weeklyBudget: WeeklyBudget;
  /** Where costs could be cut, from the same data as `spendingLimit`. */
  costCuts: CostCuts;
  /** Two ways to pay off cards and loans, from the same data and the user's saved inputs. */
  debtPayoff: DebtPayoff;
  /** The full path of the folder the agent's exports are written to; for the dashboard only. */
  exportsDir: string;
  /** Newest date first, then id. */
  receiptSuggestions: OverviewReceiptSuggestion[];
  /** Newest date first, then id. */
  receiptChoices: OverviewReceiptChoice[];
}
