// Exporting one data set: the bytes of the file, and writing it to the exports folder.
import { join } from "node:path";
import type { ExportInput } from "@finapp/shared/agent-inputs";
import {
  exportFileName,
  exportTable,
  toCsv,
  type ExportDataSet,
  type ExportFormat,
  type ExportSource,
} from "@finapp/shared/export";
import { ChangeError } from "./labeling.ts";
import { readDataSet, readDebtPayoff } from "./overview.ts";
import { enqueue } from "./queue.ts";
import { ACCOUNTS_FILE, BUDGETS_FILE, GOALS_FILE, RULES_FILE, readDataFile, writeFileAtomic } from "./storage.ts";
import { toXlsx } from "./xlsx.ts";

/** The folder, inside a data set's directory, that exports are written to. */
const EXPORTS_DIR = "exports";

const CONTENT_TYPES: Record<ExportFormat, string> = {
  csv: "text/csv; charset=utf-8",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const TOO_MANY_ROWS = "That is too many rows for Excel. Export it as CSV instead.";

export type BuiltExport = { fileName: string; contentType: string; body: Buffer; rows: number };
export type SavedExport = { dataSet: ExportDataSet; format: ExportFormat; file: string; rows: number };

// FACTORY:BEGIN read-export-source
/**
 * The ExportSource for one data set, reading only the files that data set needs, so a damaged
 * file it doesn't use doesn't matter. Start from empty values
 * { data: { accounts: [], transactions: [], labels: {} }, debts: [], budgets: {}, goals: {},
 * rules: {} } and fill in:
 * - "transactions", "cash-flow", "spending": data = await readDataSet(dir);
 * - "accounts": data.accounts = await readDataFile(dir, ACCOUNTS_FILE);
 * - "debts": data = await readDataSet(dir), debts = (await readDebtPayoff(dir, data)).debts;
 * - "budgets" / "goals" / "rules": that record = await readDataFile(dir, BUDGETS_FILE /
 *   GOALS_FILE / RULES_FILE).
 * Writes and creates nothing. Storage errors (DataFileError) pass through.
 */
async function readExportSource(dir: string, dataSet: ExportDataSet): Promise<ExportSource> {
  throw new Error("not implemented");
}
// FACTORY:END read-export-source

// FACTORY:BEGIN build-export
/**
 * The export of one data set of the directory `dir`, in memory; writes and creates nothing.
 * table = exportTable(await readExportSource(dir, input.dataSet), input.dataSet). body is
 * Buffer.from(toCsv(table), "utf8") for "csv", or toXlsx(table, input.dataSet) for "xlsx".
 * fileName = exportFileName(input.dataSet, input.format), contentType =
 * CONTENT_TYPES[input.format], rows = table.rows.length.
 * If toXlsx throws a RangeError with the message "Too many rows for Excel", throw
 * ChangeError(400, TOO_MANY_ROWS) instead; every other error passes through.
 */
export async function buildExport(dir: string, input: ExportInput): Promise<BuiltExport> {
  throw new Error("not implemented");
}
// FACTORY:END build-export

// FACTORY:BEGIN save-export
/**
 * Runs inside enqueue (the whole thing): builds the export with buildExport and writes it with
 * writeFileAtomic to join(dir, EXPORTS_DIR, fileName), replacing an earlier one. Resolves to
 * { dataSet, format, file: "exports/<fileName>" (relative, with "/"), rows } and nothing else:
 * never a full path or file contents. If building fails nothing is written and an earlier file
 * stays. Errors pass through.
 */
export function saveExport(dir: string, input: ExportInput): Promise<SavedExport> {
  throw new Error("not implemented");
}
// FACTORY:END save-export
