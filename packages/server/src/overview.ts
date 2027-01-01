// Reading a data set: the data behind the dashboard, the reports and the changes.
import { monthlyCashFlow } from "@finapp/shared/cash-flow";
import { chartData } from "@finapp/shared/charts";
import { costCuts } from "@finapp/shared/cost-cuts";
import { cashForecast } from "@finapp/shared/forecast";
import type { Overview, OverviewReceiptChoice, OverviewReceiptRef, OverviewReceiptSuggestion, OverviewTransaction } from "@finapp/shared/overview";
import { candidatesFor, EMAIL_ACCOUNT_ID, EMAIL_EXPENSE_PREFIX, possibleDuplicate, receiptTransactions, withinBankDates } from "@finapp/shared/receipts";
import { basename, join } from "node:path";
import { effectiveLabels, ruleEffect, type LabelSources } from "@finapp/shared/labels";
import { spentByCategory } from "@finapp/shared/plans";
import { spendingByMonth, type DataSet } from "@finapp/shared/reports";
import { spendingLimit } from "@finapp/shared/spending-limit";
import { weeklyBudget } from "@finapp/shared/weekly-budget";
import { debtPayoff, type DebtPayoff } from "@finapp/shared/debt-payoff";
import type { Account, ChartSpec, Receipt, Transaction } from "@finapp/shared/schemas";
import {
  DEBT_INPUTS_FILE,
  LIABILITIES_FILE,
  ACCOUNTS_FILE,
  BUDGETS_FILE,
  CATEGORIES_FILE,
  GOALS_FILE,
  listProposals,
  LABELS_FILE,
  listCharts,
  listRuleProposals,
  listTransactionMonths,
  readDataFile,
  readTransactions,
  RULES_FILE,
  RECEIPTS_FILE,
} from "./storage.ts";
import { readMetrics } from "./metrics.ts";
import { currentRevision } from "./queue.ts";
import { localDate } from "./sample.ts";

/**
 * The raw stored data of one data set directory (`dir`), with bank and imported transactions only
 * (what is in transactions/; whatever writes those files must use this, not readLabelSources), read through storage.ts: accounts
 * (ACCOUNTS_FILE, file order), labels (LABELS_FILE, as stored), rules (RULES_FILE) and
 * transactions (every month from listTransactionMonths, oldest month first, each month in file
 * order). Missing files or a missing directory give empty values. Writes and creates nothing.
 * Storage errors (DataFileError and file system errors) pass through unchanged.
 */
export async function readBankSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
  const [accounts, labels, rules] = await Promise.all([
    readDataFile(dir, ACCOUNTS_FILE),
    readDataFile(dir, LABELS_FILE),
    readDataFile(dir, RULES_FILE),
  ]);

  const months = await listTransactionMonths(dir);
  const transactions: Transaction[] = [];
  for (const month of months) {
    const monthTransactions = await readTransactions(dir, month);
    transactions.push(...monthTransactions);
  }

  return { accounts, labels, rules, transactions };
}

/**
 * readBankSources(dir) with the transactions of approved email receipts added at the end of
 * `transactions`: receiptTransactions(await readDataFile(dir, RECEIPTS_FILE)). Everything else is
 * passed on unchanged. Writes nothing; storage errors pass through.
 */
export async function readLabelSources(dir: string): Promise<LabelSources & { accounts: Account[] }> {
  const sources = await readBankSources(dir);
  const receipts = await readDataFile(dir, RECEIPTS_FILE);
  const emailTransactions = receiptTransactions(receipts);
  return { ...sources, transactions: [...sources.transactions, ...emailTransactions] };
}

/**
 * The dashboard's two lists, from every stored receipt and the BANK transactions (no email
 * expenses). Only receipts with status "open" are listed. taken = the transactionIds of the
 * attached receipts; candidates = candidatesFor(receipt, bank, taken). Each entry has exactly
 * { id, merchant, amountCents, date, subject, receivedAt, mentionsRefund, possibleDuplicate }
 * (possibleDuplicate(receipt, receipts)). No candidates: it goes in receiptSuggestions. Otherwise
 * in receiptChoices, with candidateIds: the candidates' ids in candidatesFor order. Both lists are
 * sorted by date descending (newest first), then id ascending (plain < and >).
 */
export function receiptLists(receipts: Receipt[], bank: Transaction[]): Pick<Overview, "receiptSuggestions" | "receiptChoices"> {
  const taken = new Set<string>();
  for (const r of receipts) {
    if (r.status === "attached" && r.transactionId) {
      taken.add(r.transactionId);
    }
  }

  const suggestions: OverviewReceiptSuggestion[] = [];
  const choices: OverviewReceiptChoice[] = [];

  for (const r of receipts) {
    if (r.status !== "open") continue;

    const candidates = candidatesFor(r, bank, taken);
    const entry: OverviewReceiptSuggestion = {
      id: r.id,
      merchant: r.merchant,
      amountCents: r.amountCents,
      date: r.date,
      subject: r.subject,
      receivedAt: r.receivedAt,
      mentionsRefund: r.mentionsRefund,
      possibleDuplicate: possibleDuplicate(r, receipts),
    };

    if (candidates.length === 0) {
      suggestions.push(entry);
    } else {
      choices.push({ ...entry, candidateIds: candidates.map((c) => c.id) });
    }
  }

  const sortFn = (a: { date: string; id: string }, b: { date: string; id: string }) => {
    if (a.date > b.date) return -1;
    if (a.date < b.date) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  };

  return {
    receiptSuggestions: suggestions.sort(sortFn),
    receiptChoices: choices.sort(sortFn),
  };
}

/**
 * Transaction id to the receipt behind it, each value exactly { id, merchant, date, subject }:
 * an "attached" receipt is under its transactionId; an "approved" one under EMAIL_EXPENSE_PREFIX
 * + id. Open and rejected receipts are left out.
 */
export function receiptRefs(receipts: Receipt[]): Map<string, OverviewReceiptRef> {
  const map = new Map<string, OverviewReceiptRef>();

  for (const r of receipts) {
    if (r.status === "attached" && r.transactionId) {
      map.set(r.transactionId, {
        id: r.id,
        merchant: r.merchant,
        date: r.date,
        subject: r.subject,
      });
    } else if (r.status === "approved") {
      map.set(EMAIL_EXPENSE_PREFIX + r.id, {
        id: r.id,
        merchant: r.merchant,
        date: r.date,
        subject: r.subject,
      });
    }
  }

  return map;
}

/**
 * What the reports use: readLabelSources(dir), with `labels` replaced by
 * effectiveLabels(sources), so every report follows the approved rules. Returns only
 * { accounts, transactions, labels }. Writes and creates nothing.
 */
export async function readDataSet(dir: string): Promise<DataSet> {
  const sources = await readLabelSources(dir);
  return {
    accounts: sources.accounts,
    transactions: sources.transactions,
    labels: effectiveLabels(sources),
  };
}

/**
 * A new array with the charts sorted by spec.title, then id, both ascending with plain < (not
 * localeCompare). Does not change its input.
 */
export function sortCharts<T extends { id: string; spec: ChartSpec }>(charts: readonly T[]): T[] {
  return [...charts].sort((a, b) => {
    if (a.spec.title < b.spec.title) return -1;
    if (a.spec.title > b.spec.title) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });
}

/**
 * The data set a directory holds: basename(dir) when it is "sandbox" or "production" (exact
 * match), else "sample".
 */
function dataSetOf(dir: string): Overview["dataSet"] {
  const name = basename(dir);
  if (name === "sandbox") return "sandbox";
  if (name === "production") return "production";
  return "sample";
}

/**
 * The budget and goal lists of an Overview, from BUDGETS_FILE, GOALS_FILE and listProposals(dir).
 * `data` holds effective labels and `month` is the newest month with data, or null.
 * - budgets: one { category, limitCents, spentCents } per entry of BUDGETS_FILE;
 * - goals: one { name, targetCents, targetDate } per entry of GOALS_FILE;
 * - budgetProposals: one { id, category, limitCents, spentCents, currentLimitCents } per proposal
 *   of kind "budget"; currentLimitCents is the approved limit of that category or null;
 * - goalProposals: one { id, name, targetCents, targetDate, current } per proposal of kind "goal";
 *   current is the approved { targetCents, targetDate } of that name or null.
 * spentCents is spentByCategory(data, month).get(category) ?? 0. Look records up with
 * Object.hasOwn. budgets and budgetProposals are sorted by category, goals and goalProposals by
 * name, with plain < (not localeCompare). Exactly those keys (no "kind"). Writes nothing; storage
 * errors pass through.
 */
export async function readPlans(
  dir: string,
  data: DataSet,
  month: string | null,
): Promise<Pick<Overview, "budgets" | "goals" | "budgetProposals" | "goalProposals">> {
  const budgetsFile = await readDataFile(dir, BUDGETS_FILE);
  const goalsFile = await readDataFile(dir, GOALS_FILE);
  const proposals = await listProposals(dir);

  const spent = spentByCategory(data, month);

  const budgets: Overview["budgets"] = Object.entries(budgetsFile)
    .map(([category, limitCents]) => ({
      category,
      limitCents,
      spentCents: spent.get(category) ?? 0,
    }))
    .sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));

  const goals: Overview["goals"] = Object.entries(goalsFile)
    .map(([name, { targetCents, targetDate }]) => ({
      name,
      targetCents,
      targetDate,
    }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  const budgetProposals: Overview["budgetProposals"] = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "budget"
      ? [{
          id,
          category: proposal.category,
          limitCents: proposal.limitCents,
          spentCents: spent.get(proposal.category) ?? 0,
          currentLimitCents: Object.hasOwn(budgetsFile, proposal.category)
            ? budgetsFile[proposal.category]!
            : null,
        }]
      : [],
  ).sort((a, b) => (a.category < b.category ? -1 : a.category > b.category ? 1 : 0));

  const goalProposals: Overview["goalProposals"] = proposals.flatMap(({ id, proposal }) =>
    proposal.kind === "goal"
      ? (() => {
          const old = Object.hasOwn(goalsFile, proposal.name) ? goalsFile[proposal.name] : undefined;
          return [{
            id,
            name: proposal.name,
            targetCents: proposal.targetCents,
            targetDate: proposal.targetDate,
            current: old ? { targetCents: old.targetCents, targetDate: old.targetDate } : null,
          }];
        })()
      : [],
  ).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));

  return { budgets, goals, budgetProposals, goalProposals };
}

/**
 * debtPayoff(data.accounts, data.transactions, <LIABILITIES_FILE>, <DEBT_INPUTS_FILE>), the two
 * files read with readDataFile (both imported from storage.ts). The transactions are first limited
 * with withinBankDates, so an email expense never moves "today". Writes nothing. A damaged file
 * rejects with DataFileError.
 */
export async function readDebtPayoff(dir: string, data: Pick<DataSet, "accounts" | "transactions">): Promise<DebtPayoff> {
  const [liabilities, inputs] = await Promise.all([
    readDataFile(dir, LIABILITIES_FILE),
    readDataFile(dir, DEBT_INPUTS_FILE),
  ]);
  const { transactions } = withinBankDates({ accounts: data.accounts, transactions: data.transactions, labels: {} });
  return debtPayoff(data.accounts, transactions, liabilities, inputs);
}

/**
 * Builds the Overview of one data set directory from readLabelSources(dir) and
 * listRuleProposals(dir), with labels = effectiveLabels(sources):
 * - accounts: in file order;
 * - transactions: sorted by `date` then `id`, both descending (plain string comparison with < and
 *   >, not localeCompare). Each gets `category`: that of labels[id] if Object.hasOwn(labels, id),
 *   else null;
 * - categories: CATEGORIES_FILE, as stored;
 * - cashFlow: monthlyCashFlow(accounts, transactions, labels);
 * - spending: spendingByMonth({ accounts, transactions, labels });
 * - rules: one { merchant, category, matching } per entry of sources.rules (Object.entries),
 *   matching from ruleEffect(sources, merchant, category);
 * - ruleProposals: one { id, merchant, category, matching, changing } per waiting proposal,
 *   the counts from ruleEffect.
 * rules and ruleProposals are sorted by merchant with plain < (not localeCompare).
 * Missing files or a missing directory give empty arrays. Writes and creates nothing. Storage
 * errors pass through unchanged.
 * Also:
 * - revision: currentRevision(), read BEFORE any file (the first statement), so a change made
 *   during the read causes one more refresh instead of being missed;
 * - budgets, goals, budgetProposals, goalProposals: readPlans(dir, the data set with the
 *   effective labels, the newest month of cashFlow or null);
 * - charts: listCharts(dir) in sortCharts order, each { id, spec, data: chartData({ accounts,
 *   transactions: the sorted transactions, labels: effective }, spec) };
 * - forecast: cashForecast of the same accounts, transactions and effective labels;
 * - spendingLimit: spendingLimit of that same data;
 * - weeklyBudget: weeklyBudget of that same data and `today`, the computer's local date;
 * - costCuts: costCuts of that same data;
 * - metrics, metricProposals: readMetrics(dir, that same data);
 * - debtPayoff: readDebtPayoff(dir, those accounts and transactions);
 * - exportsDir: join(dir, "exports"). Reading does not create that folder;
 * - receiptSuggestions, receiptChoices: receiptLists of RECEIPTS_FILE and the bank transactions;
 *   each transaction gets `receipt` from receiptRefs, or null;
 * - forecast, spendingLimit, weeklyBudget, costCuts and debtPayoff see the data withinBankDates.
 */
export async function readOverview(dir: string, today: string = localDate(new Date())): Promise<Overview> {
  const revision = currentRevision();

  const sources = await readLabelSources(dir);
  const effective = effectiveLabels(sources);

  // Sort transactions by date then id, both descending
  const sortedTransactions = [...sources.transactions].sort((a, b) => {
    if (a.date < b.date) return 1;
    if (a.date > b.date) return -1;
    if (a.id < b.id) return 1;
    if (a.id > b.id) return -1;
    return 0;
  });

  const receipts = await readDataFile(dir, RECEIPTS_FILE);
  const refs = receiptRefs(receipts);
  const bank = sources.transactions.filter((tx) => tx.accountId !== EMAIL_ACCOUNT_ID);
  const current = withinBankDates({ accounts: sources.accounts, transactions: sortedTransactions, labels: effective });

  // Build overview transactions with category from effective labels
  const overviewTransactions: OverviewTransaction[] = sortedTransactions.map((tx) => ({
    ...tx,
    category: Object.hasOwn(effective, tx.id) ? effective[tx.id]!.category : null,
    receipt: refs.get(tx.id) ?? null,
  }));

  // Read categories from CATEGORIES_FILE
  const categories = await readDataFile(dir, CATEGORIES_FILE);

  // Cash flow and spending
  const cashFlow = monthlyCashFlow(sources.accounts, sortedTransactions, effective);
  const spending = spendingByMonth({
    accounts: sources.accounts,
    transactions: sortedTransactions,
    labels: effective,
  });

  // Rules: one per entry of sources.rules, sorted by merchant
  const rules: Overview["rules"] = Object.entries(sources.rules)
    .map(([merchant, category]) => ({
      merchant,
      category,
      matching: ruleEffect(sources, merchant, category).matching,
    }))
    .sort((a, b) => (a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0));

  // Rule proposals: one per waiting proposal, sorted by merchant
  const proposals = await listRuleProposals(dir);
  const ruleProposals: Overview["ruleProposals"] = proposals
    .map(({ id, proposal }) => {
      const { matching, changing } = ruleEffect(sources, proposal.merchant, proposal.category);
      return {
        id,
        merchant: proposal.merchant,
        category: proposal.category,
        matching,
        changing,
      };
    })
    .sort((a, b) => (a.merchant < b.merchant ? -1 : a.merchant > b.merchant ? 1 : 0));

  // Charts: listCharts(dir) in sortCharts order
  const chartsList = await listCharts(dir);
  const sortedCharts = sortCharts(chartsList);
  const charts: Overview["charts"] = sortedCharts.map((chart) => ({
    id: chart.id,
    spec: chart.spec,
    data: chartData({
      accounts: sources.accounts,
      transactions: sortedTransactions,
      labels: effective,
    }, chart.spec),
  }));

  const plans = await readPlans(
    dir,
    { accounts: sources.accounts, transactions: sortedTransactions, labels: effective },
    cashFlow[0]?.month ?? null,
  );

  const metrics = await readMetrics(dir, { accounts: sources.accounts, transactions: sortedTransactions, labels: effective });

  return {
    ...plans,
    ...metrics,
    revision,
    dataSet: dataSetOf(dir),
    accounts: sources.accounts,
    transactions: overviewTransactions,
    cashFlow,
    categories,
    spending,
    rules,
    ruleProposals,
    charts,
    ...receiptLists(receipts, bank),
    forecast: cashForecast(current),
    spendingLimit: spendingLimit(current),
    weeklyBudget: weeklyBudget(current, today),
    costCuts: costCuts(current),
    debtPayoff: await readDebtPayoff(dir, { accounts: sources.accounts, transactions: sortedTransactions }),
    exportsDir: join(dir, "exports"),
  };
}
