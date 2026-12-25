// The logic behind the Import section: reading the chosen file, the preview and the request.
import { cleanBankText } from "@finapp/shared/bank-text";
import { formatCents } from "@finapp/shared/money";
import type { Account, Transaction } from "@finapp/shared/schemas";
import { duplicateRows, parseCsv, parseStatementAmount, type CsvMapping, type CsvRecord, type ImportRow } from "@finapp/shared/statement";
import { useRef, useState } from "react";
import { loadPdfLines } from "./load.ts";

const MAX_CSV_BYTES = 10 * 1024 * 1024;
/** The server's limit for a PDF, checked here so it isn't uploaded in vain. */
const MAX_PDF_BYTES = 10 * 1024 * 1024;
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
  if (choice === "new") return "new";
  if (imported.some((a) => a.id === choice)) return choice;
  if (imported.length > 0) return imported[0]!.id;
  return "new";
}
// FACTORY:END account-choice

// FACTORY:BEGIN is-pdf-file
/**
 * True if the file's first five bytes are "%PDF-" (read with file.slice(0, 5).text()).
 */
export async function isPdfFile(file: Blob): Promise<boolean> {
  const slice = file.slice(0, 5);
  const text = await slice.text();
  return text === "%PDF-";
}
// FACTORY:END is-pdf-file

// FACTORY:BEGIN use-import-file
/**
 * A React hook holding the chosen statement. file starts null, loading false, error "".
 * choose(f): first clears file and error and counts the call, so anything still loading is
 * ignored; with null it then sets loading false and does nothing more. Else loading is true while:
 * - isPdfFile(f) and f is over MAX_PDF_BYTES: error "That file is over 10 MB. Download a shorter
 *   date range, or use CSV." and no request;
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
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const callCount = useRef(0);

  const choose = (f: File | null) => {
    const currentCall = ++callCount.current;
    setFile(null);
    setError("");
    if (f === null) {
      setLoading(false);
      return;
    }

    const importId = crypto.randomUUID();

    const doCsv = async () => {
      if (f.size > MAX_CSV_BYTES) {
        if (callCount.current === currentCall) {
          setError("That file is over 10 MB.");
          setLoading(false);
        }
        return;
      }
      try {
        const text = await f.text();
        if (callCount.current === currentCall) {
          setFile({ importId, kind: "csv", records: parseCsv(text) });
          setLoading(false);
        }
      } catch {
        if (callCount.current === currentCall) {
          setError("Couldn't read that file.");
          setLoading(false);
        }
      }
    };

    const doPdf = async () => {
      if (f.size > MAX_PDF_BYTES) {
        if (callCount.current === currentCall) {
          setError("That file is over 10 MB. Download a shorter date range, or use CSV.");
          setLoading(false);
        }
        return;
      }
      setLoading(true);
      try {
        const result = await loadPdfLines(token, f);
        if (callCount.current !== currentCall) return;
        if (result.status === "loaded") {
          setFile({ importId, kind: "pdf", lines: result.lines });
          setLoading(false);
        } else if (result.status === "locked") {
          onLocked();
        } else {
          setError(result.message);
          setLoading(false);
        }
      } catch {
        if (callCount.current === currentCall) {
          setError("Couldn't read that file.");
          setLoading(false);
        }
      }
    };

    setLoading(true);
    isPdfFile(f).then((isPdf) => {
      if (callCount.current !== currentCall) return;
      if (isPdf) {
        doPdf();
      } else {
        doCsv();
      }
    }).catch(() => {
      if (callCount.current === currentCall) {
        setError("Couldn't read that file.");
        setLoading(false);
      }
    });
  };

  const clear = () => {
    ++callCount.current;
    setFile(null);
    setLoading(false);
    setError("");
  };

  return { file, loading, error, choose, clear };
}
// FACTORY:END use-import-file

// FACTORY:BEGIN column-names
/**
 * The option text for each column, as many as the longest of the first 20 records. With headerRow
 * >= 0: that record's cell, trimmed, or "Column <n>" (n from 1) when empty. With -1: "Column <n>:
 * <the first record's cell, trimmed, first 30 characters>", or "Column <n>" when that is empty.
 */
export function columnNames(records: CsvRecord[], headerRow: number): string[] {
  const limit = Math.min(records.length, 20);
  let maxCols = 0;
  for (let i = 0; i < limit; i++) {
    const len = records[i]!.cells.length;
    if (len > maxCols) maxCols = len;
  }

  const result: string[] = [];
  for (let n = 0; n < maxCols; n++) {
    const colNum = n + 1;
    if (headerRow >= 0) {
      const cell = records[headerRow]?.cells[n];
      const trimmed = cell?.trim();
      result.push(trimmed ? trimmed : `Column ${colNum}`);
    } else {
      const firstCell = records[0]?.cells[n];
      const trimmed = firstCell?.trim();
      if (trimmed) {
        result.push(`Column ${colNum}: ${trimmed.slice(0, 30)}`);
      } else {
        result.push(`Column ${colNum}`);
      }
    }
  }
  return result;
}
// FACTORY:END column-names

// FACTORY:BEGIN mapping-complete
/**
 * True if the date column and the amount column (or both out and in) are chosen, that is >= 0.
 * The description may be -1.
 */
export function mappingComplete(mapping: CsvMapping): boolean {
  if (mapping.date < 0) return false;
  if (mapping.amount.kind === "single") return mapping.amount.column >= 0;
  return mapping.amount.out >= 0 && mapping.amount.in >= 0;
}
// FACTORY:END mapping-complete

// FACTORY:BEGIN preview-rows
/**
 * The rows of the preview. For each row i: amountCents is reversed if edits.get(i)?.flipped;
 * duplicate = duplicateRows(those rows, existing)[i]; ticked = edits.get(i)?.ticked ?? !duplicate.
 * Does not change its inputs.
 */
export function previewRows(rows: ImportRow[], existing: Transaction[], edits: RowEdits): PreviewRow[] {
  const adjustedRows = rows.map((row, i) => {
    const flip = edits.get(i)?.flipped;
    return { ...row, amountCents: flip ? -row.amountCents : row.amountCents };
  });

  const duplicates = duplicateRows(adjustedRows, existing);

  return adjustedRows.map((row, i) => {
    const edit = edits.get(i);
    const ticked = edit?.ticked ?? !duplicates[i]!;
    return { ...row, duplicate: duplicates[i]!, ticked };
  });
}
// FACTORY:END preview-rows

// FACTORY:BEGIN summary-text
/**
 * "<n> transactions, <in> in, <out> out" for the ticked rows ("1 transaction" for one), where in
 * is formatCents of the sum of positive amounts and out of the positive sum of negative ones.
 */
export function summaryText(rows: PreviewRow[]): string {
  const ticked = rows.filter((r) => r.ticked);
  const count = ticked.length;
  const inSum = ticked.filter((r) => r.amountCents > 0).reduce((sum, r) => sum + r.amountCents, 0);
  const outSum = -ticked.filter((r) => r.amountCents < 0).reduce((sum, r) => sum + r.amountCents, 0);
  const transactionWord = count === 1 ? "transaction" : "transactions";
  return `${count} ${transactionWord}, ${formatCents(inSum)} in, ${formatCents(outSum)} out`;
}
// FACTORY:END summary-text

// FACTORY:BEGIN skipped-text
/**
 * "" for none. Else "Skipped lines: 3, 7" with the first SHOWN_SKIPPED numbers, followed by
 * " and <n> more" when there are more.
 */
export function skippedText(lines: number[]): string {
  if (lines.length === 0) return "";
  const shown = lines.slice(0, SHOWN_SKIPPED);
  const rest = lines.length - SHOWN_SKIPPED;
  const part = shown.join(", ");
  if (rest > 0) {
    return `Skipped lines: ${part} and ${rest} more`;
  }
  return `Skipped lines: ${part}`;
}
// FACTORY:END skipped-text

// FACTORY:BEGIN balance-cents
/**
 * The stored balance for what the user typed, or null if it is not an amount. The value is
 * parseStatementAmount(text).cents; for "credit" and "loan" (the text is the amount owed) it is
 * reversed. Never -0 (use 0 - cents).
 */
export function balanceCents(text: string, type: Account["type"]): number | null {
  const parsed = parseStatementAmount(text);
  if (parsed === null) return null;
  let cents = parsed.cents;
  if (type === "credit" || type === "loan") {
    cents = -cents;
  }
  return cents === 0 ? 0 : cents;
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
 *    Rule 5 applies to an existing account too: it must never send null for a non-blank balance.
 * An existing account with a blank balance sends balanceCents null. New: name and institution are
 * the trimmed name and bank.
 */
export function saveRequest(importId: string, draft: AccountDraft, account: Account | null, rows: PreviewRow[]): { body: SaveRequest } | { error: string } {
  const ticked = rows.filter((r) => r.ticked);
  if (ticked.length === 0) return { error: "Tick at least one transaction." };

  const isNew = account === null;
  const trimmedName = draft.name.trim();
  const trimmedBank = draft.bank.trim();

  if (isNew) {
    if (trimmedName.length === 0 || trimmedBank.length === 0) {
      return { error: "Enter a name and bank for the new account." };
    }
    if (trimmedName.length > 60 || trimmedBank.length > 60 || cleanBankText(trimmedName) !== trimmedName || cleanBankText(trimmedBank) !== trimmedBank) {
      return { error: "Use a name and bank of up to 60 characters, without long numbers." };
    }
    if (draft.balance.trim().length === 0) {
      if (draft.type === "credit" || draft.type === "loan") {
        return { error: "Enter the amount owed now." };
      }
      return { error: "Enter the balance now." };
    }
    const bc = balanceCents(draft.balance, draft.type);
    if (bc === null) {
      return { error: "Enter the balance as an amount, like 1234.56." };
    }
    return {
      body: {
        importId,
        account: { kind: "new", name: trimmedName, institution: trimmedBank, type: draft.type, balanceCents: bc },
        rows: ticked.map((r) => ({ date: r.date, description: r.description, amountCents: r.amountCents })),
      },
    };
  }

  // Existing account
  const trimmedBalance = draft.balance.trim();
  if (trimmedBalance.length > 0) {
    const bc = balanceCents(draft.balance, account.type);
    if (bc === null) {
      return { error: "Enter the balance as an amount, like 1234.56." };
    }
  }
  const bc = balanceCents(trimmedBalance.length === 0 ? "" : draft.balance, account.type);
  return {
    body: {
      importId,
      account: { kind: "existing", id: account.id, balanceCents: bc },
      rows: ticked.map((r) => ({ date: r.date, description: r.description, amountCents: r.amountCents })),
    },
  };
}
// FACTORY:END save-request
