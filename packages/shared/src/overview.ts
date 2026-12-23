// What GET /api/overview replies with. Types only.
import type { MonthlyCashFlow } from "./cash-flow.ts";
import type { Account, Category, Transaction } from "./schemas.ts";

export type OverviewTransaction = Transaction & { category: Category | null };

export interface Overview {
  accounts: Account[];
  transactions: OverviewTransaction[];
  cashFlow: MonthlyCashFlow[];
}
