// The data sets the user can export, as plain tables, and the CSV form of a table. Pure: no zod
// and no Node imports, so the web bundle can use it.
import { cleanBankText } from "./bank-text.ts";
import { flowOf, monthlyCashFlow } from "./cash-flow.ts";
import type { Debt } from "./debt-payoff.ts";
import { cleanMerchant } from "./labels.ts";
import type { DataSet } from "./reports.ts";
import type { Category, Goal } from "./schemas.ts";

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
  throw new Error("not implemented");
}
// FACTORY:END cents-to-decimal

// FACTORY:BEGIN export-file-name
/** The exported file's name: "<dataSet>.<format>", such as "cash-flow.xlsx". */
export function exportFileName(dataSet: ExportDataSet, format: ExportFormat): string {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END transaction-rows

// FACTORY:BEGIN account-rows
/**
 * One row per account of source.data.accounts, in the stored order: cleanBankText(name),
 * cleanBankText(institution), type, balanceCents (never -0), creditLimitCents (null stays
 * null). No ids.
 */
function accountRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END account-rows

// FACTORY:BEGIN debt-rows
/**
 * One row per debt of source.debts, in the given order: cleanBankText(name), owedCents (never
 * -0), aprPercent, minimumCents (null stays null). No ids.
 */
function debtRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
}
// FACTORY:END debt-rows

// FACTORY:BEGIN cash-flow-rows
/**
 * One row per entry of monthlyCashFlow(data.accounts, data.transactions, data.labels), in its
 * order: month, inCents, outCents, netCents. No transactions: [].
 */
function cashFlowRows(source: ExportSource): Cell[][] {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
// FACTORY:END csv-cell

// FACTORY:BEGIN to-csv
/**
 * The table as CSV text: a BOM ("\uFEFF"), a header line with the column names (each as
 * csvCell(name, "text")), then one line per row with csvCell(value, column kind). Cells are
 * joined with ",", and every line, the last one included, ends in "\r\n". Changes nothing.
 */
export function toCsv(table: Table): string {
  throw new Error("not implemented");
}
// FACTORY:END to-csv
