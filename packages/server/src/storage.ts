// The one way to read and write the data directory. Every file is validated in both directions.
import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  accountsSchema,
  labelsSchema,
  liabilitiesSchema,
  rulesSchema,
  transactionSchema,
  type Account,
  type Category,
  type Label,
  type Liability,
  type Transaction,
} from "@finapp/shared/schemas";
import type { z } from "zod";

export type DataSet = "sample" | "sandbox" | "production";

/** A data file that is damaged or would be. Never carries file contents or values. */
export class DataFileError extends Error {
  override name = "DataFileError";
}

export interface DataFile<T> {
  name: string;
  schema: z.ZodType<T>;
  empty: () => T;
}

export const ACCOUNTS_FILE: DataFile<Account[]> = {
  name: "accounts.json",
  schema: accountsSchema,
  empty: () => [],
};

export const LIABILITIES_FILE: DataFile<Liability[]> = {
  name: "liabilities.json",
  schema: liabilitiesSchema,
  empty: () => [],
};

export const LABELS_FILE: DataFile<Record<string, Label>> = {
  name: "labels.json",
  schema: labelsSchema,
  empty: () => ({}),
};

export const RULES_FILE: DataFile<Record<string, Category>> = {
  name: "rules.json",
  schema: rulesSchema,
  empty: () => ({}),
};

/** A month, 01 to 12. */
const MONTH = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

// FACTORY:BEGIN data-set-dir
/**
 * The directory of one data set: <dataDir>/<set> (use path.join).
 */
export function dataSetDir(dataDir: string, set: DataSet): string {
  throw new Error("not implemented");
}
// FACTORY:END data-set-dir

// FACTORY:BEGIN invalid-value-message
/**
 * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
 * issue joined with "." (for example "0.balanceCents"). If that path is empty, returns
 * "<prefix>: invalid value". Uses nothing else from the error (never its message or input).
 */
function invalidValueMessage(prefix: string, error: z.ZodError): string {
  throw new Error("not implemented");
}
// FACTORY:END invalid-value-message

// FACTORY:BEGIN write-file-atomic
/**
 * Replaces the file at `path` with `text` (UTF-8) so a reader sees the old or the new file.
 * 1. Creates missing parent directories with mode 0o700 (mkdir recursive).
 * 2. Creates a uniquely named temporary file `<path>.<randomUUID()>.tmp`, in the same
 *    directory, with open(tmp, "wx", 0o600).
 * 3. Writes the text, flushes it to disk (handle.sync()), closes the handle.
 * 4. Renames the temporary file over `path`.
 * If anything after the temporary file's creation fails, closes the handle, removes the
 * temporary file and rejects with the original error (a cleanup failure must not replace it).
 * The old file is then untouched.
 */
export async function writeFileAtomic(path: string, text: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END write-file-atomic

// FACTORY:BEGIN read-data-file
/**
 * Reads and validates <dir>/<file.name>.
 * A missing file (error code "ENOENT") resolves to file.empty(). Other file system errors
 * pass through unchanged. Text that is not valid JSON (including an empty file) rejects with
 * DataFileError("<name> is damaged: not valid JSON"). A value that fails file.schema rejects
 * with DataFileError(invalidValueMessage("<name> is damaged", error)). <name> is file.name.
 * No error carries the file's contents, in its message or as a `cause`.
 */
export async function readDataFile<T>(dir: string, file: DataFile<T>): Promise<T> {
  throw new Error("not implemented");
}
// FACTORY:END read-data-file

// FACTORY:BEGIN write-data-file
/**
 * Validates `value` with file.schema, then writes it to <dir>/<file.name> with
 * writeFileAtomic, as JSON indented by two spaces with a final newline.
 * An invalid value rejects with
 * DataFileError(invalidValueMessage("Refusing to write <name>", error)) and writes nothing
 * (no directory is created either).
 */
export async function writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END write-data-file

// FACTORY:BEGIN transaction-file-name
/**
 * The name, relative to a data set directory, of one month's file:
 * "transactions/<month>.jsonl". A month that does not match MONTH (for example "2026-13",
 * "2026-1", "../x") throws RangeError("Month must look like 2026-12").
 */
function transactionFileName(month: string): string {
  throw new Error("not implemented");
}
// FACTORY:END transaction-file-name

// FACTORY:BEGIN list-transaction-months
/**
 * The months ("YYYY-MM", matching MONTH) that have a <dir>/transactions/<month>.jsonl,
 * oldest first. Every other name is ignored, and so are directories (read the entries with
 * withFileTypes). A missing transactions directory (code "ENOENT") resolves to []. Other
 * file system errors pass through.
 */
export async function listTransactionMonths(dir: string): Promise<string[]> {
  throw new Error("not implemented");
}
// FACTORY:END list-transaction-months

// FACTORY:BEGIN read-transactions
/**
 * Reads one month's file: one JSON transaction per line, returned in file order.
 * transactionFileName(month) is called first, so a malformed month rejects with its
 * RangeError before the disk is touched. A missing file (code "ENOENT") resolves to [];
 * other file system errors pass through. Lines that are blank (empty after trim) are skipped.
 * A line that is bad JSON, fails transactionSchema, has a date outside `month`, or repeats an
 * earlier line's id rejects with DataFileError("transactions/<month>.jsonl is damaged: line <n>"),
 * where n counts from 1 and includes blank lines. No error carries file contents.
 */
export async function readTransactions(dir: string, month: string): Promise<Transaction[]> {
  throw new Error("not implemented");
}
// FACTORY:END read-transactions

// FACTORY:BEGIN write-transactions
/**
 * Replaces one month's file, using writeFileAtomic: one JSON object per line, sorted by
 * `date` then `id` (plain string comparison with < and >, not localeCompare), each line ending
 * in "\n". An empty array writes an empty file. The input array is not changed.
 * transactionFileName(month) is called first (RangeError for a malformed month). Then items
 * are checked in input order; one that fails transactionSchema, has a date outside `month`, or
 * repeats an earlier id rejects with
 * DataFileError("Refusing to write transactions/<month>.jsonl: invalid item <index>")
 * (index from 0) and nothing is written.
 */
export async function writeTransactions(
  dir: string,
  month: string,
  transactions: Transaction[],
): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END write-transactions
