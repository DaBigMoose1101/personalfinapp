// The data sets the user can export, as plain tables, and the CSV form of a table. Pure: no zod
// and no Node imports, so the web bundle can use it.
import { cleanBankText } from "./bank-text.ts";
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import type { Debt } from "./debt-payoff.ts";
import { cleanMerchant } from "./labels.ts";
import type { DataSet } from "./reports.ts";
import type { Account, Category, Goal } from "./schemas.ts";

export const EXPORT_DATA_SETS = ["transactions", "accounts", "debts", "cash-flow", "spending", "budgets", "goals", "rules"] as const;
export type ExportDataSet = (typeof EXPORT_DATA_SETS)[number];
export const EXPORT_FORMATS = ["csv", "xlsx"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
/** money: integer cents; date: YYYY-MM-DD. */
export type ColumnKind = "text" | "money" | "date" | "number";
export type Column = { name: string; kind: ColumnKind };
export type Cell = string | number | null;
export type Table = { columns: Column[]; rows: Cell[][] };
export type ExportSource = {
  /** With the effective labels. */
  data: DataSet;
  /** DebtPayoff.debts. */
  debts: Debt[];
  budgets: Record<string, number>;
  goals: Record<string, Goal>;
  rules: Record<string, Category>;
};

const text = (name: string): Column => ({ name, kind: "text" });
const money = (name: string): Column => ({ name, kind: "money" });
const date = (name: string): Column => ({ name, kind: "date" });
const number = (name: string): Column => ({ name, kind: "number" });

const COLUMNS: Record<ExportDataSet, Column[]> = {
  transactions: [date("Date"), text("Account"), text("Institution"), text("Merchant"), text("Description"), text("Category"), money("Amount"), text("Pending")],
  accounts: [text("Account"), text("Institution"), text("Type"), money("Balance"), money("Credit limit")],
  debts: [text("Account"), money("Owed"), number("Yearly rate %"), money("Minimum payment")],
  "cash-flow": [text("Month"), money("Money in"), money("Money out"), money("Net")],
  spending: [text("Month"), text("Category"), money("Amount"), number("Transactions")],
  budgets: [text("Category"), money("Monthly limit")],
  goals: [text("Goal"), money("Target amount"), date("Target date")],
  rules: [text("Merchant"), text("Category")],
};

/** A table of `dataSet` with its columns (a copy) and the given rows. */
function tableOf(dataSet: ExportDataSet, rows: Cell[][]): Table {
  return { columns: COLUMNS[dataSet].map((column) => ({ ...column })), rows };
}

// FACTORY:BEGIN cents-to-decimal
/**
 * Whole cents as a plain decimal number: -123456 is "-1234.56", 5 is "0.05", -5 is "-0.05",
 * 100 is "1.00", 0 and -0 are "0.00". No "$" and no thousands separators. Integer arithmetic
 * only (% and subtraction), never dividing into a fraction and rounding.
 * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer, like
 * formatCents.
 */
export function centsToDecimal(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("cents must be a whole number");
  }

  const negative = cents < 0;
  const absCents = Math.abs(cents);

  const remainder = absCents % 100;
  const dollars = (absCents - remainder) / 100;
  const centsStr = remainder.toString().padStart(2, "0");

  const sign = negative ? "-" : "";
  return sign + dollars + "." + centsStr;
}
// FACTORY:END cents-to-decimal

// FACTORY:BEGIN export-file-name
/** The exported file's name: "<dataSet>.<format>", such as "cash-flow.xlsx". */
export function exportFileName(dataSet: ExportDataSet, format: ExportFormat): string {
  return dataSet + "." + format;
}
// FACTORY:END export-file-name

// FACTORY:BEGIN transaction-rows
/**
 * One row per transaction of source.data, sorted by date then id, both descending (plain < and >,
 * not localeCompare). Cells: date; account name and institution of the account with id
 * accountId, each through cleanBankText (both null if there is no such account);
 * cleanMerchant(merchant) (may be null); cleanBankText(description); the category of
 * labels[id] if Object.hasOwn(labels, id), else "unlabeled"; amountCents (never -0);
 * "Yes" if pending else "No". No ids. Changes no input (sort a copy).
 */
function transactionRows(source: ExportSource): Cell[][] {
  const { accounts, transactions, labels } = source.data;
  const accountMap = new Map<string, Account>();
  for (const acc of accounts) accountMap.set(acc.id, acc);

  const sorted = [...transactions].sort((a, b) => {
    if (a.date > b.date) return -1;
    if (a.date < b.date) return 1;
    if (a.id > b.id) return -1;
    if (a.id < b.id) return 1;
    return 0;
  });

  return sorted.map((tx) => {
    const acc = accountMap.get(tx.accountId);
    const acctName = acc ? cleanBankText(acc.name) : null;
    const institution = acc ? cleanBankText(acc.institution) : null;
    const merchant = cleanMerchant(tx.merchant);
    const description = cleanBankText(tx.description);
    const category = Object.hasOwn(labels, tx.id) ? labels[tx.id]!.category : "unlabeled";
    const amount = tx.amountCents || 0;
    const pending = tx.pending ? "Yes" : "No";
    return [tx.date, acctName, institution, merchant, description, category, amount, pending];
  });
}
// FACTORY:END transaction-rows

// FACTORY:BEGIN account-rows
/**
 * One row per account of source.data.accounts, in the stored order: cleanBankText(name),
 * cleanBankText(institution), type, balanceCents (never -0), creditLimitCents (null stays
 * null). No ids.
 */
function accountRows(source: ExportSource): Cell[][] {
  return source.data.accounts.map((acc) => [
    cleanBankText(acc.name),
    cleanBankText(acc.institution),
    acc.type,
    acc.balanceCents || 0,
    acc.creditLimitCents,
  ]);
}
// FACTORY:END account-rows

// FACTORY:BEGIN debt-rows
/**
 * One row per debt of source.debts, in the given order: cleanBankText(name), owedCents (never
 * -0), aprPercent, minimumCents (null stays null). No ids.
 */
function debtRows(source: ExportSource): Cell[][] {
  return source.debts.map((d) => [
    cleanBankText(d.name),
    d.owedCents || 0,
    d.aprPercent,
    d.minimumCents,
  ]);
}
// FACTORY:END debt-rows

// FACTORY:BEGIN cash-flow-rows
/**
 * One row per entry of monthlyCashFlow(data.accounts, data.transactions, data.labels), in its
 * order: month, inCents, outCents, netCents. No transactions: [].
 */
function cashFlowRows(source: ExportSource): Cell[][] {
  const { accounts, transactions, labels } = source.data;
  if (transactions.length === 0) return [];
  const monthly = monthlyCashFlow(accounts, transactions, labels);
  return monthly.map((m) => [m.month, m.inCents, m.outCents, m.netCents]);
}
// FACTORY:END cash-flow-rows

// FACTORY:BEGIN spending-rows
/**
 * Spending by month and category. For each transaction, contribution =
 * flowOf(type of its account (undefined if unknown), amountCents, category or null).outCents,
 * where category is that of labels[id] if Object.hasOwn(labels, id), else null. A contribution
 * of 0 is skipped. Sum the rest and count them by month (first 7 characters of date) and
 * category name ("unlabeled" for null), in a Map (a category may be called "constructor").
 * A row is [month, category, summed cents (never -0; negative when refunds exceed spending; a
 * group summing to 0 keeps its row), number of transactions]. Order: month descending, then
 * amount descending, then category ascending (plain < and >, not localeCompare).
 */
function spendingRows(source: ExportSource): Cell[][] {
  const { accounts, transactions, labels } = source.data;
  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of accounts) accountTypes.set(acc.id, acc.type);

  const sums = new Map<string, Map<string, { cents: number; count: number }>>();

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const accountType = accountTypes.get(tx.accountId);
    const category = Object.hasOwn(labels, tx.id) ? labels[tx.id]!.category : null;
    const contribution = flowOf(accountType, tx.amountCents, category).outCents;
    if (contribution === 0) continue;

    const catName = category ?? "unlabeled";
    let monthMap = sums.get(month);
    if (monthMap === undefined) {
      monthMap = new Map();
      sums.set(month, monthMap);
    }
    const entry = monthMap.get(catName);
    if (entry === undefined) {
      monthMap.set(catName, { cents: contribution, count: 1 });
    } else {
      entry.cents += contribution;
      entry.count += 1;
    }
  }

  const rows: Cell[][] = [];
  for (const [month, monthMap] of sums) {
    for (const [catName, entry] of monthMap) {
      rows.push([month, catName, entry.cents || 0, entry.count]);
    }
  }

  rows.sort((a, b) => {
    if (a[0]! > b[0]!) return -1;
    if (a[0]! < b[0]!) return 1;
    const aCents = a[2] as number, bCents = b[2] as number;
    if (aCents > bCents) return -1;
    if (aCents < bCents) return 1;
    if (a[1]! < b[1]!) return -1;
    if (a[1]! > b[1]!) return 1;
    return 0;
  });

  return rows;
}
// FACTORY:END spending-rows

// FACTORY:BEGIN plan-rows
/**
 * The rows of the three stored records, each from Object.entries, sorted by its first cell's
 * key with plain < and > (not localeCompare):
 * - "budgets": [category, limit in cents] of source.budgets, by category;
 * - "goals": [name, targetCents, targetDate (may be null)] of source.goals, by name;
 * - "rules": [cleanMerchant(merchant), category] of source.rules, by the stored merchant key.
 * A record with a key such as "constructor" is an ordinary entry. No entries: [].
 */
function planRows(source: ExportSource, dataSet: "budgets" | "goals" | "rules"): Cell[][] {
  if (dataSet === "budgets") {
    return Object.entries(source.budgets)
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([category, limit]) => [category, limit || 0]);
  }

  if (dataSet === "goals") {
    return Object.entries(source.goals)
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([name, goal]) => [name, goal.targetCents, goal.targetDate]);
  }

  return Object.entries(source.rules)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([merchant, category]) => [cleanMerchant(merchant), category]);
}
// FACTORY:END plan-rows

// FACTORY:BEGIN export-table
/**
 * The table of one data set: tableOf(dataSet, rows), with rows from transactionRows
 * ("transactions"), accountRows ("accounts"), debtRows ("debts"), cashFlowRows ("cash-flow"),
 * spendingRows ("spending") or planRows ("budgets", "goals", "rules"). No data gives the columns
 * and no rows. Changes none of its inputs.
 */
export function exportTable(source: ExportSource, dataSet: ExportDataSet): Table {
  if (dataSet === "transactions") return tableOf(dataSet, transactionRows(source));
  if (dataSet === "accounts") return tableOf(dataSet, accountRows(source));
  if (dataSet === "debts") return tableOf(dataSet, debtRows(source));
  if (dataSet === "cash-flow") return tableOf(dataSet, cashFlowRows(source));
  if (dataSet === "spending") return tableOf(dataSet, spendingRows(source));
  return tableOf(dataSet, planRows(source, dataSet));
}
// FACTORY:END export-table

// FACTORY:BEGIN csv-cell
/**
 * One cell of a CSV line. null is "". By `kind`:
 * - "money": centsToDecimal(value);
 * - "number": String(value); "date": the text as it is;
 * - "text": the text, with a "'" put in front if it matches /^\s*[=+\-@＝＋－＠]/ or starts with a
 *   tab or a carriage return (so a spreadsheet never runs it as a formula). Only text cells get
 *   this: money -1200 stays -12.00.
 * After that, for any kind, a result containing '"', ",", ";", tab, "\r" or "\n" is wrapped in
 * '"' with every '"' inside doubled.
 */
function csvCell(value: Cell, kind: ColumnKind): string {
  let result: string;

  if (value === null) {
    result = "";
  } else if (kind === "money") {
    result = centsToDecimal(value as number);
  } else if (kind === "number") {
    result = String(value);
  } else if (kind === "date") {
    result = value as string;
  } else {
    result = value as string;
    if (/^\s*[=+\-@＝＋－＠]/.test(result) || result.startsWith("\t") || result.startsWith("\r")) {
      result = "'" + result;
    }
  }

  if (
    result.includes('"') ||
    result.includes(",") ||
    result.includes(";") ||
    result.includes("\t") ||
    result.includes("\r") ||
    result.includes("\n")
  ) {
    result = '"' + result.replace(/"/g, '""') + '"';
  }

  return result;
}
// FACTORY:END csv-cell

// FACTORY:BEGIN to-csv
/**
 * The table as CSV text: a BOM ("\uFEFF"), a header line with the column names (each as
 * csvCell(name, "text")), then one line per row with csvCell(value, column kind). Cells are
 * joined with ",", and every line, the last one included, ends in "\r\n". Changes nothing.
 */
export function toCsv(table: Table): string {
  let csv = "\uFEFF";

  const header = table.columns.map((col) => csvCell(col.name, "text")).join(",");
  csv += header + "\r\n";

  for (const row of table.rows) {
    const line = row.map((cell, i) => csvCell(cell, table.columns[i]!.kind)).join(",");
    csv += line + "\r\n";
  }

  return csv;
}
// FACTORY:END to-csv
