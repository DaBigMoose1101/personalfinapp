// The logic behind the Import section: reading the chosen file, the preview and the request.
import { cleanBankText } from "@finapp/shared/bank-text";
import { formatCents } from "@finapp/shared/money";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { duplicateRows, parseCsv, parseStatementAmount, type CsvMapping, type CsvRecord, type ImportRow } from "@finapp/shared/statement";
import { useRef, useState } from "react";
import { loadPdfLines } from "./load.ts";

const MAX_CSV_BYTES = 10 * 1024 * 1024;
/** How many skipped line numbers are written out. */
const SHOWN_SKIPPED = 10;

export type ChosenFile = { importId: string } & ({ kind: "csv"; records: CsvRecord[] } | { kind: "pdf"; lines: string[] });
/** What the account fields hold. choice is an account id, "new", or "" for the default. */
export type AccountDraft = { choice: string; name: string; bank: string; type: Account["type"]; balance: string };
/** The user's changes to preview rows, by row index. */
export type RowEdits = ReadonlyMap<number, { ticked?: boolean; flipped?: boolean }>;
export type PreviewRow = ImportRow & { ticked: boolean; duplicate: boolean };
export type SaveRequest = {
  importId: string;
  account:
    | { kind: "existing"; id: string; balanceCents: number | null }
    | { kind: "new"; name: string; institution: string; type: Account["type"]; balanceCents: number };
  rows: ImportRow[];
};
export type ImportFile = {
  file: ChosenFile | null;
  loading: boolean;
  error: string;
  choose: (file: File | null) => void;
  clear: () => void;
};

// FACTORY:BEGIN account-choice
/**
 * The selected account: `choice` if it is "new" or the id of one of `imported`; else the first of
 * `imported`'s ids, or "new" when there are none.
 */
export function accountChoice(choice: string, imported: Account[]): string {
  throw new Error("not implemented");
}
// FACTORY:END account-choice

// FACTORY:BEGIN is-pdf-file
/**
 * True if the file's first five bytes are "%PDF-" (read with file.slice(0, 5).text()).
 */
export async function isPdfFile(file: Blob): Promise<boolean> {
  throw new Error("not implemented");
}
// FACTORY:END is-pdf-file

// FACTORY:BEGIN use-import-file
/**
 * A React hook holding the chosen statement. file starts null, loading false, error "".
 * choose(f): first clears file and error; with null, nothing more. Else loading is true while:
 * - isPdfFile(f): await loadPdfLines(token, f). "loaded": file = { importId, kind: "pdf", lines };
 *   "locked": onLocked(); "error": error = the message.
 * - else (CSV): over MAX_CSV_BYTES: error "That file is over 10 MB." (and no reading). Else file =
 *   { importId, kind: "csv", records: parseCsv(await f.text()) }.
 * A failure to read the file: error "Couldn't read that file.". importId is crypto.randomUUID(),
 * made once per choose. A result that arrives after a later choose or clear is ignored (count
 * calls in a useRef). No request is made for a CSV.
 * clear(): back to the start, and ignores anything still loading.
 */
export function useImportFile(token: string, onLocked: () => void): ImportFile {
  throw new Error("not implemented");
}
// FACTORY:END use-import-file

// FACTORY:BEGIN column-names
/**
 * The option text for each column, as many as the longest of the first 20 records. With headerRow
 * >= 0: that record's cell, trimmed, or "Column <n>" (n from 1) when empty. With -1: "Column <n>:
 * <the first record's cell, trimmed, first 30 characters>", or "Column <n>" when that is empty.
 */
export function columnNames(records: CsvRecord[], headerRow: number): string[] {
  throw new Error("not implemented");
}
// FACTORY:END column-names

// FACTORY:BEGIN mapping-complete
/**
 * True if the date column and the amount column (or both out and in) are chosen, that is >= 0.
 * The description may be -1.
 */
export function mappingComplete(mapping: CsvMapping): boolean {
  throw new Error("not implemented");
}
// FACTORY:END mapping-complete

// FACTORY:BEGIN preview-rows
/**
 * The rows of the preview. For each row i: amountCents is reversed if edits.get(i)?.flipped;
 * duplicate = duplicateRows(those rows, existing)[i]; ticked = edits.get(i)?.ticked ?? !duplicate.
 * Does not change its inputs.
 */
export function previewRows(rows: ImportRow[], existing: Transaction[], edits: RowEdits): PreviewRow[] {
  throw new Error("not implemented");
}
// FACTORY:END preview-rows

// FACTORY:BEGIN summary-text
/**
 * "<n> transactions, <in> in, <out> out" for the ticked rows ("1 transaction" for one), where in
 * is formatCents of the sum of positive amounts and out of the positive sum of negative ones.
 */
export function summaryText(rows: PreviewRow[]): string {
  throw new Error("not implemented");
}
// FACTORY:END summary-text

// FACTORY:BEGIN skipped-text
/**
 * "" for none. Else "Skipped lines: 3, 7" with the first SHOWN_SKIPPED numbers, followed by
 * " and <n> more" when there are more.
 */
export function skippedText(lines: number[]): string {
  throw new Error("not implemented");
}
// FACTORY:END skipped-text

// FACTORY:BEGIN balance-cents
/**
 * The stored balance for what the user typed, or null if it is not an amount. The value is
 * parseStatementAmount(text).cents; for "credit" and "loan" (the text is the amount owed) it is
 * reversed. Never -0 (use 0 - cents).
 */
export function balanceCents(text: string, type: Account["type"]): number | null {
  throw new Error("not implemented");
}
// FACTORY:END balance-cents

// FACTORY:BEGIN save-request
/**
 * The body to POST to /api/import/save, or the message saying why not. `account` is the selected
 * existing account, or null for a new one. Rows are the ticked ones, as {date, description,
 * amountCents} only. Checked in this order, returning { error }:
 * 1. no ticked row: "Tick at least one transaction."
 * 2. new: name or bank (both trimmed) empty: "Enter a name and bank for the new account."
 * 3. new: name or bank over 60 characters, or changed by cleanBankText: "Use a name and bank of up
 *    to 60 characters, without long numbers."
 * 4. new with a blank balance: "Enter the balance now.", or for "credit" and "loan" "Enter the
 *    amount owed now."
 * 5. a non-blank balance for which balanceCents (with the account's type, or draft.type when new)
 *    is null: "Enter the balance as an amount, like 1234.56."
 * An existing account with a blank balance sends balanceCents null. New: name and institution are
 * the trimmed name and bank.
 */
export function saveRequest(importId: string, draft: AccountDraft, account: Account | null, rows: PreviewRow[]): { body: SaveRequest } | { error: string } {
  throw new Error("not implemented");
}
// FACTORY:END save-request
