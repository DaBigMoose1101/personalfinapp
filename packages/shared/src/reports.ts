// The finished numbers behind the read tools. Pure functions; no zod at run time.
// Every money value is a string from formatCents, summed in integer cents first. Text from banks
// and merchants is cleaned with cleanBankText and appears only inside an `untrusted` object.
import type { CashFlowInput, CategoriesInput, MoneyFlowInput, TransactionsInput } from "./agent-inputs.ts";
import { cleanBankText } from "./bank-text.ts";
import { CATEGORIES } from "./categories.ts";
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import { costCuts, type CostCut } from "./cost-cuts.ts";
import type { DebtPayoff, PayoffPlan } from "./debt-payoff.ts";
import { cashForecast, type Cadence, type CashForecast, type Direction } from "./forecast.ts";
import { cleanMerchant, merchantChoices, type LabelSources } from "./labels.ts";
import { formatCents } from "./money.ts";
import { spendingLimit, type LimitItem } from "./spending-limit.ts";
import type { Account, Category, Label, Transaction } from "./schemas.ts";
import { weeklyBudget } from "./weekly-budget.ts";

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

/** One month's spending by category. `total` and each amount are formatCents strings. */
export type MonthlySpending = { month: string; total: string; groups: Group[] };

export type CategoriesReport = {
  builtIn: Category[];
  /** The categories the user created. */
  yours: Category[];
  totalMerchants: number;
  merchants: {
    use: Category | null;
    conflicting: boolean;
    rule: Category | null;
    yourChoices: { category: Category; count: number }[];
    untrusted: { merchant: string };
  }[];
};

/** The cash forecast as the agent sees it: money as text, names only inside `untrusted`. */
export type ForecastReport = {
  asOf: string | null;
  unavailable: CashForecast["unavailable"];
  recurring: {
    direction: Direction;
    category: Category | null;
    every: Cadence;
    amount: string;
    varies: boolean;
    lastDate: string;
    nextDate: string;
    untrusted: { name: string };
  }[];
  forecast: null | {
    start: string;
    points: { days: number; date: string; in: string; bills: string; other: string; balance: string }[];
    lowest: { date: string; balance: string };
    upcoming: { date: string; direction: Direction; amount: string; untrusted: { name: string } }[];
    assumptions: string[];
  };
};

/** The spending limit as the agent sees it: money as text, bank names only inside `untrusted`. */
export type SpendingLimitReport = {
  asOf: string | null;
  limit: null | {
    month: string;
    daysLeft: number;
    income: string;
    bills: string;
    debt: string;
    savings: string;
    spent: string;
    left: string;
    perDay: string;
    perWeek: string;
    shortfall: string;
    items: { date: string; kind: LimitItem["kind"]; amount: string; expected: boolean; untrusted: { name: string } }[];
    assumptions: string[];
  };
};

/** The cost cuts as the agent sees them: money as text, bank names only inside `untrusted`. */
export type CostCutsReport = {
  asOf: string | null;
  months: string[];
  cuts: {
    kind: CostCut["kind"];
    category: Category;
    current: string;
    target: string;
    saving: string;
    lowestMonth: string | null;
    untrusted?: { name: string };
  }[];
  total: string;
  unlabeled: string;
  assumptions: string[];
};

/** The most merchants one reply lists. */
const MAX_CHOICE_MERCHANTS = 200;

/** One group before formatting: its name (a category or cleaned merchant), sum and size. */
export type GroupSum = { name: string | null; cents: number; count: number };

/**
 * The category of labels[id] if Object.hasOwn(labels, id), else null. So an id such as
 * "constructor" is safe.
 */
function labelOf(labels: Record<string, Label>, id: string): Category | null {
  return Object.hasOwn(labels, id) ? labels[id]!.category : null;
}

/** { in, out, net } as formatCents strings, where net is inCents - outCents. */
function formatTotals(inCents: number, outCents: number): Totals {
  return {
    in: formatCents(inCents),
    out: formatCents(outCents),
    net: formatCents(inCents - outCents),
  };
}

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
  const ZERO = "$0.00";
  let cash = 0;
  let owed = 0;

  const accounts = data.accounts.map((a) => {
    if (a.type === "checking" || a.type === "savings") {
      cash += a.balanceCents;
    } else {
      owed -= a.balanceCents;
    }
    return {
      id: a.id,
      type: a.type,
      balance: formatCents(a.balanceCents),
      creditLimit: a.creditLimitCents === null ? null : formatCents(a.creditLimitCents),
      untrusted: {
        name: cleanBankText(a.name),
        institution: cleanBankText(a.institution),
      },
    };
  });

  const transactionDates = data.transactions.length === 0
    ? null
    : (() => {
        let from = data.transactions[0]!.date;
        let to = from;
        for (let i = 1; i < data.transactions.length; i++) {
          const d = data.transactions[i]!.date;
          if (d < from) from = d;
          if (d > to) to = d;
        }
        return { from, to };
      })();

  return {
    totals: {
      cash: formatCents(cash),
      owed: formatCents(owed),
      net: formatCents(cash - owed),
    },
    transactionDates,
    accounts,
  };
}

/**
 * True if every whitespace-separated word of `search` appears, ignoring case (toLowerCase), in
 * `merchant` or in `description` (each word may be in either one). Words are plain text, never
 * patterns. A search that is empty or all whitespace matches everything.
 */
function matchesSearch(search: string, merchant: string | null, description: string): boolean {
  if (search.trim() === "") return true;

  const words = search.trim().split(/\s+/);
  const lowerMerchant = merchant?.toLowerCase();
  const lowerDesc = description.toLowerCase();

  return words.every((word) => {
    const lowerWord = word.toLowerCase();
    return (lowerMerchant !== undefined && lowerMerchant.includes(lowerWord)) ||
      lowerDesc.includes(lowerWord);
  });
}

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
  const accountIds = new Set(data.accounts.map((a) => a.id));
  if (input.accountId !== undefined && !accountIds.has(input.accountId)) {
    throw new ReportInputError("No account has that id");
  }

  const filtered = data.transactions.filter((tx) => {
    if (input.from !== undefined && tx.date < input.from) return false;
    if (input.to !== undefined && tx.date > input.to) return false;
    if (input.accountId !== undefined && tx.accountId !== input.accountId) return false;
    if (input.category !== undefined) {
      const cat = labelOf(data.labels, tx.id);
      if (input.category === "unlabeled" ? cat !== null : cat !== input.category) return false;
    }
    if (input.search !== undefined) {
      const m = cleanMerchant(tx.merchant);
      const d = cleanBankText(tx.description);
      if (!matchesSearch(input.search, m, d)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (a.date > b.date) return -1;
    if (a.date < b.date) return 1;
    if (a.id > b.id) return -1;
    if (a.id < b.id) return 1;
    return 0;
  });

  const total = sorted.length;

  let totalIn = 0;
  let totalOut = 0;
  for (const tx of filtered) {
    const acc = data.accounts.find((a) => a.id === tx.accountId);
    const cat = labelOf(data.labels, tx.id);
    const flow = flowOf(acc?.type, tx.amountCents, cat);
    totalIn += flow.inCents;
    totalOut += flow.outCents;
  }

  const page = sorted.slice(input.offset, input.offset + input.limit);
  const nextOffset = (input.offset + input.limit < total) ? input.offset + input.limit : null;

  return {
    total,
    totals: formatTotals(totalIn, totalOut),
    nextOffset,
    transactions: page.map((tx) => {
      const acc = data.accounts.find((a) => a.id === tx.accountId);
      const cat = labelOf(data.labels, tx.id);
      return {
        id: tx.id,
        date: tx.date,
        accountId: tx.accountId,
        amount: formatCents(tx.amountCents),
        category: cat,
        pending: tx.pending,
        untrusted: {
          merchant: cleanMerchant(tx.merchant),
          description: cleanBankText(tx.description),
        },
      };
    }),
  };
}

/**
 * Money in and out by month. Takes monthlyCashFlow(accounts, transactions, labels) (newest
 * first), drops months after input.toMonth (if given), and keeps the newest input.months.
 * totals covers the months returned; earlierMonths counts the older ones left out.
 * Each month: { month, in, out, net } with formatCents strings. No data: zero totals, 0, [].
 */
export function cashFlowReport(data: DataSet, input: CashFlowInput): CashFlowReport {
  const monthly = monthlyCashFlow(data.accounts, data.transactions, data.labels);

  let filtered = monthly;
  const toMonth = input.toMonth;
  if (toMonth !== undefined) {
    filtered = monthly.filter((m) => m.month <= toMonth);
  }

  const keep = Math.min(input.months, filtered.length);
  const months = filtered.slice(0, keep);
  const earlierMonths = filtered.length - keep;

  let totalIn = 0;
  let totalOut = 0;
  for (const m of months) {
    totalIn += m.inCents;
    totalOut += m.outCents;
  }

  return {
    totals: formatTotals(totalIn, totalOut),
    earlierMonths,
    months: months.map((m) => ({
      month: m.month,
      in: formatCents(m.inCents),
      out: formatCents(m.outCents),
      net: formatCents(m.netCents),
    })),
  };
}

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
  const sorted = [...sums].sort((a, b) => {
    if (a.cents !== b.cents) return b.cents - a.cents;
    if (a.name === null) return 1;
    if (b.name === null) return -1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  const totalCents = sorted.reduce((sum, g) => sum + g.cents, 0);

  const groups: Group[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const g = sorted[i]!;
    if (groups.length >= limit) break;
    const pct = totalCents > 0 ? `${(g.cents / totalCents * 100).toFixed(1)}%`.replace("-0.0", "0.0") : null;
    if (key === "category") {
      groups.push({
        category: g.name as Category | null,
        amount: formatCents(g.cents),
        share: pct,
        count: g.count,
      });
    } else {
      groups.push({
        untrusted: { merchant: g.name },
        amount: formatCents(g.cents),
        share: pct,
        count: g.count,
      });
    }
  }

  const remaining = sorted.slice(limit);
  const rest = remaining.length > 0
    ? {
        groups: remaining.length,
        count: remaining.reduce((sum, g) => sum + g.count, 0),
        amount: formatCents(remaining.reduce((sum, g) => sum + g.cents, 0)),
      }
    : null;

  return { groups, rest };
}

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
  const filtered = data.transactions.filter((tx) => {
    if (input.from !== undefined && tx.date < input.from) return false;
    if (input.to !== undefined && tx.date > input.to) return false;
    return true;
  });

  const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));

  const period = filtered.length === 0
    ? null
    : (() => {
        let from = filtered[0]!.date;
        let to = from;
        for (let i = 1; i < filtered.length; i++) {
          const d = filtered[i]!.date;
          if (d < from) from = d;
          if (d > to) to = d;
        }
        return { from, to };
      })();

  const comesFromMap = new Map<string | null, { cents: number; count: number }>();
  const goesToMap = new Map<string | null, { cents: number; count: number }>();

  for (const tx of filtered) {
    const acc = accountTypes.get(tx.accountId);
    const cat = labelOf(data.labels, tx.id);
    const flow = flowOf(acc, tx.amountCents, cat);

    if (flow.inCents !== 0) {
      const merchant = cleanMerchant(tx.merchant);
      const entry = comesFromMap.get(merchant);
      if (entry) {
        entry.cents += flow.inCents;
        entry.count += 1;
      } else {
        comesFromMap.set(merchant, { cents: flow.inCents, count: 1 });
      }
    }

    if (flow.outCents !== 0) {
      const name = input.groupBy === "category" ? labelOf(data.labels, tx.id) : cleanMerchant(tx.merchant);
      const entry = goesToMap.get(name);
      if (entry) {
        entry.cents += flow.outCents;
        entry.count += 1;
      } else {
        goesToMap.set(name, { cents: flow.outCents, count: 1 });
      }
    }
  }

  const comesFromSums = [...comesFromMap.entries()].map(([name, v]) => ({ name, cents: v.cents, count: v.count }));
  const goesToSums = [...goesToMap.entries()].map(([name, v]) => ({ name, cents: v.cents, count: v.count }));

  let totalIn = 0;
  for (const g of comesFromSums) totalIn += g.cents;
  let totalOut = 0;
  for (const g of goesToSums) totalOut += g.cents;

  return {
    period,
    totals: formatTotals(totalIn, totalOut),
    comesFrom: buildSide(comesFromSums, "merchant", input.limit),
    goesTo: buildSide(goesToSums, input.groupBy, input.limit),
  };
}

/**
 * Spending by category for each month, matching what the agent sees. One item per item of
 * monthlyCashFlow(data.accounts, data.transactions, data.labels), in that order (newest first,
 * months with nothing included). For each month: report = moneyFlowReport(data, { from: month +
 * "-01", to: month + "-31", groupBy: "category", limit: 100 }); the item is
 * { month, total: report.totals.out, groups: report.goesTo.groups }. No data gives [].
 * Changes none of its inputs.
 */
export function spendingByMonth(data: DataSet): MonthlySpending[] {
  const monthly = monthlyCashFlow(data.accounts, data.transactions, data.labels);
  if (monthly.length === 0) return [];

  return monthly.map((m) => {
    const report = moneyFlowReport(data, { from: m.month + "-01", to: m.month + "-31", groupBy: "category", limit: 100 });
    return { month: m.month, total: report.totals.out, groups: report.goesTo.groups };
  });
}

/**
 * The categories and the user's past choices: { builtIn: a copy of CATEGORIES, yours: a copy of
 * `yours`, totalMerchants, merchants }. merchants comes from merchantChoices(sources), only the
 * one equal to input.merchant if that is given, at most MAX_CHOICE_MERCHANTS; totalMerchants is
 * the count before that cut. Each is { use, conflicting, rule, yourChoices: choices, untrusted:
 * { merchant } }. The merchant appears only inside `untrusted`. Changes none of its inputs.
 */
export function categoriesReport(
  sources: LabelSources,
  yours: Category[],
  input: CategoriesInput,
): CategoriesReport {
  const allChoices = merchantChoices(sources);

  // Filter to only the requested merchant if given
  const filtered = input.merchant !== undefined
    ? allChoices.filter((c) => c.merchant === input.merchant)
    : allChoices;

  const totalMerchants = filtered.length;

  // Take at most MAX_CHOICE_MERCHANTS
  const merchants = filtered.slice(0, MAX_CHOICE_MERCHANTS).map((c) => ({
    use: c.use,
    conflicting: c.conflicting,
    rule: c.rule,
    yourChoices: c.choices,
    untrusted: { merchant: c.merchant },
  }));

  return {
    builtIn: [...CATEGORIES],
    yours: [...yours],
    totalMerchants,
    merchants,
  };
}

/**
 * cashForecast(data) for the agent, with exactly the keys of ForecastReport. Every amount is
 * formatCents text (startCents -> start, inCents -> in, billsCents -> bills, otherCents -> other,
 * balanceCents -> balance, amountCents -> amount). Each name appears only as untrusted: { name }.
 * Order is kept. asOf, unavailable, dates, days, varies, every, direction, category and assumptions
 * are copied. forecast is null when cashForecast's is null. Changes none of its inputs.
 */
export function forecastReport(data: DataSet): ForecastReport {
  const cf = cashForecast(data);

  const recurring = cf.recurring.map((item) => ({
    direction: item.direction,
    category: item.category,
    every: item.every,
    amount: formatCents(item.amountCents),
    varies: item.varies,
    lastDate: item.lastDate,
    nextDate: item.nextDate,
    untrusted: { name: item.name },
  }));

  const forecast = cf.forecast === null
    ? null
    : {
        start: formatCents(cf.forecast.startCents),
        points: cf.forecast.points.map((p) => ({
          days: p.days,
          date: p.date,
          in: formatCents(p.inCents),
          bills: formatCents(p.billsCents),
          other: formatCents(p.otherCents),
          balance: formatCents(p.balanceCents),
        })),
        lowest: {
          date: cf.forecast.lowest.date,
          balance: formatCents(cf.forecast.lowest.balanceCents),
        },
        upcoming: cf.forecast.upcoming.map((u) => ({
          date: u.date,
          direction: u.direction,
          amount: formatCents(u.amountCents),
          untrusted: { name: u.name },
        })),
        assumptions: [...cf.forecast.assumptions],
      };

  return {
    asOf: cf.asOf,
    unavailable: cf.unavailable,
    recurring,
    forecast,
  };
}

/**
 * spendingLimit(data) for the agent, with exactly the keys of SpendingLimitReport. asOf is copied.
 * limit is null when spendingLimit's is null. Otherwise month and daysLeft are copied;
 * incomeCents -> income, billsCents -> bills, debtCents -> debt, savingsCents -> savings,
 * spentCents -> spent, leftCents -> left (may be negative), perDayCents -> perDay, perWeekCents ->
 * perWeek and shortfallCents -> shortfall, each as formatCents text. Each item, in order, is
 * { date, kind, amount: formatCents(amountCents), expected, untrusted: { name } }. assumptions is a
 * copy. No *Cents key and no name outside an item's `untrusted`; the limit has no `untrusted` of its
 * own. Changes none of its inputs.
 */
export function spendingLimitReport(data: DataSet): SpendingLimitReport {
  const sl = spendingLimit(data);

  const limit = sl.limit === null
    ? null
    : {
        month: sl.limit.month,
        daysLeft: sl.limit.daysLeft,
        income: formatCents(sl.limit.incomeCents),
        bills: formatCents(sl.limit.billsCents),
        debt: formatCents(sl.limit.debtCents),
        savings: formatCents(sl.limit.savingsCents),
        spent: formatCents(sl.limit.spentCents),
        left: formatCents(sl.limit.leftCents),
        perDay: formatCents(sl.limit.perDayCents),
        perWeek: formatCents(sl.limit.perWeekCents),
        shortfall: formatCents(sl.limit.shortfallCents),
        items: sl.limit.items.map((item) => ({
          date: item.date,
          kind: item.kind,
          amount: formatCents(item.amountCents),
          expected: item.expected,
          untrusted: { name: item.name },
        })),
        assumptions: [...sl.limit.assumptions],
      };

  return {
    asOf: sl.asOf,
    limit,
  };
}

export type WeeklyBudgetReport = {
  month: string;
  firstDate: string;
  lastDate: string;
  newestDate: string | null;
  spent: string;
  budget: null | {
    leftAtStart: string;
    daysLeft: number;
    days: number;
    amount: string;
    remaining: string;
    shortfall: string;
  };
};

// FACTORY:BEGIN weekly-budget-report
/**
 * weeklyBudget(data, today) for the agent: exactly the keys { month, firstDate, lastDate,
 * newestDate, spent, budget }, in that order, where spent is formatCents(spentCents). budget is
 * null when weeklyBudget's is, else exactly { leftAtStart: formatCents(leftAtStartCents),
 * daysLeft, days, amount: formatCents(budgetCents), remaining: formatCents(remainingCents),
 * shortfall: formatCents(shortfallCents) }. daysLeft and days stay numbers. No *Cents key and no
 * bank text. Changes none of its inputs; throws nothing.
 */
export function weeklyBudgetReport(data: DataSet, today: string): WeeklyBudgetReport {
  const wb = weeklyBudget(data, today);

  return {
    month: wb.month,
    firstDate: wb.firstDate,
    lastDate: wb.lastDate,
    newestDate: wb.newestDate,
    spent: formatCents(wb.spentCents),
    budget: wb.budget === null
      ? null
      : {
          leftAtStart: formatCents(wb.budget.leftAtStartCents),
          daysLeft: wb.budget.daysLeft,
          days: wb.budget.days,
          amount: formatCents(wb.budget.budgetCents),
          remaining: formatCents(wb.budget.remainingCents),
          shortfall: formatCents(wb.budget.shortfallCents),
        },
  };
}
// FACTORY:END weekly-budget-report

export type DebtPlanReport = {
  months: number;
  payoffMonth: string | null;
  interest: string;
  paid: string;
  firstPaidMonths: number;
  debts: { accountId: string; months: number; payoffMonth: string | null; interest: string; untrusted: { name: string } }[];
};

export type DebtPayoffReport = {
  asOf: string | null;
  extraPayment: string;
  monthlyPayment: string;
  debts: {
    accountId: string;
    owed: string;
    aprPercent: number | null;
    minimumPayment: string | null;
    included: boolean;
    untrusted: { name: string };
  }[];
  highestRate: DebtPlanReport | null;
  smallestBalance: DebtPlanReport | null;
  interestSaved: string | null;
  assumptions: string[];
};

/**
 * One plan for the agent, or null for null. Exactly these keys, in this order: months,
 * payoffMonth, interest (formatCents(interestCents)), paid (formatCents(paidCents)),
 * firstPaidMonths, debts: each, in order, { accountId, months, payoffMonth, interest:
 * formatCents(interestCents), untrusted: { name } }. Changes no input.
 */
function debtPlanReport(plan: PayoffPlan | null): DebtPlanReport | null {
  if (plan === null) return null;
  return {
    months: plan.months,
    payoffMonth: plan.payoffMonth,
    interest: formatCents(plan.interestCents),
    paid: formatCents(plan.paidCents),
    firstPaidMonths: plan.firstPaidMonths,
    debts: plan.debts.map((d) => ({
      accountId: d.accountId,
      months: d.months,
      payoffMonth: d.payoffMonth,
      interest: formatCents(d.interestCents),
      untrusted: { name: d.name },
    })),
  };
}

/**
 * The comparison for the agent, with exactly the keys of DebtPayoffReport, in that order. asOf is
 * copied; extraPayment and monthlyPayment are formatCents of extraCents and monthlyCents. Each
 * debt, in order, is { accountId, owed: formatCents(owedCents), aprPercent, minimumPayment:
 * formatCents(minimumCents) or null when unknown, included: aprPercent and minimumCents are both
 * not null (0 counts as known), untrusted: { name } }; no lenderApr/lenderMinimum. highestRate and
 * smallestBalance are debtPlanReport of each plan. interestSaved is formatCents(smallestBalance
 * interestCents - highestRate interestCents) (may be negative or "$0.00"), null if either plan is
 * null. assumptions is a copy. No *Cents key, and no name outside `untrusted`. Changes no input.
 */
export function debtPayoffReport(payoff: DebtPayoff): DebtPayoffReport {
  const debts = payoff.debts.map((d) => ({
    accountId: d.accountId,
    owed: formatCents(d.owedCents),
    aprPercent: d.aprPercent,
    minimumPayment: d.minimumCents === null ? null : formatCents(d.minimumCents),
    included: d.aprPercent !== null && d.minimumCents !== null,
    untrusted: { name: d.name },
  }));

  const highestRate = debtPlanReport(payoff.highestRate);
  const smallestBalance = debtPlanReport(payoff.smallestBalance);

  const interestSaved = (payoff.highestRate !== null && payoff.smallestBalance !== null)
    ? formatCents(payoff.smallestBalance.interestCents - payoff.highestRate.interestCents)
    : null;

  return {
    asOf: payoff.asOf,
    extraPayment: formatCents(payoff.extraCents),
    monthlyPayment: formatCents(payoff.monthlyCents),
    debts,
    highestRate,
    smallestBalance,
    interestSaved,
    assumptions: [...payoff.assumptions],
  };
}

/**
 * costCuts(data) for the agent, with exactly the keys asOf, months, cuts, total, unlabeled and
 * assumptions, in that order. asOf is copied; months and assumptions are copies; totalCents ->
 * total and unlabeledCents -> unlabeled, as formatCents text. Each cut, in order, is
 * { kind, category, current, target, saving, lowestMonth } (currentCents -> current, targetCents
 * -> target, savingCents -> saving, as formatCents text), plus untrusted: { name } only when
 * kind is "subscription" (the other kinds have no `untrusted` key at all). No *Cents key and no
 * name outside `untrusted`. Changes none of its inputs.
 */
export function costCutsReport(data: DataSet): CostCutsReport {
  const cuts = costCuts(data);

  return {
    asOf: cuts.asOf,
    months: [...cuts.months],
    cuts: cuts.cuts.map((cut) => {
      const entry: {
        kind: CostCut["kind"];
        category: Category;
        current: string;
        target: string;
        saving: string;
        lowestMonth: string | null;
        untrusted?: { name: string };
      } = {
        kind: cut.kind,
        category: cut.category,
        current: formatCents(cut.currentCents),
        target: formatCents(cut.targetCents),
        saving: formatCents(cut.savingCents),
        lowestMonth: cut.lowestMonth,
      };

      if (cut.kind === "subscription" && cut.name !== null) {
        entry.untrusted = { name: cleanBankText(cut.name) };
      }

      return entry;
    }),
    total: formatCents(cuts.totalCents),
    unlabeled: formatCents(cuts.unlabeledCents),
    assumptions: [...cuts.assumptions],
  };
}
