// Hand-made data for the forecast tests.
import type { DataSet } from "./reports.ts";
import type { Account, Category, Transaction } from "./schemas.ts";

export const account = (id: string, type: Account["type"], balanceCents = 0): Account => ({
  id, name: id, institution: "Test Bank", type, balanceCents, creditLimitCents: null,
});

export type Spec = {
  date: string;
  cents: number;
  merchant?: string | null;
  description?: string;
  accountId?: string;
  category?: Category;
  pending?: boolean;
};

/** Accounts "chk", "sav", "card" and "loan", with ids t1, t2, ... in the given order. */
export function dataSet(specs: Spec[], accounts?: Account[]): DataSet {
  const transactions: Transaction[] = [];
  const labels: DataSet["labels"] = {};
  specs.forEach((s, i) => {
    const id = `t${i + 1}`;
    transactions.push({
      id, accountId: s.accountId ?? "chk", date: s.date, amountCents: s.cents,
      description: s.description ?? "BANK TEXT", merchant: s.merchant === undefined ? "Shop" : s.merchant,
      pending: s.pending ?? false, pendingTransactionId: null,
    });
    if (s.category !== undefined) labels[id] = { category: s.category, setBy: "agent" };
  });
  return {
    accounts: accounts ?? [account("chk", "checking", 100000), account("sav", "savings", 50000), account("card", "credit"), account("loan", "loan", -500000)],
    transactions,
    labels,
  };
}

/** The same payee on each date. */
export const series = (dates: string[], cents: number | number[], extra: Omit<Spec, "date" | "cents"> = {}): Spec[] =>
  dates.map((date, i) => ({ date, cents: typeof cents === "number" ? cents : cents[i]!, ...extra }));
