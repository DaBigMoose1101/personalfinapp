// Importing a CSV or PDF statement: choose a file, check what was read, import it.
import type { Overview } from "@finapp/shared/overview";
import type { Account } from "@finapp/shared/schemas";
import {
  csvRows,
  guessCsvMapping,
  guessStatementEnd,
  isImportedAccount,
  listImports,
  MAX_IMPORT_ROWS,
  statementRows,
  type CsvMapping,
  type CsvRecord,
  type ImportSummary,
  type ReadResult,
} from "@finapp/shared/statement";
import { useEffect, useId, useState, type ReactElement } from "react";
import type { Change } from "./changes.ts";
import { formatDay } from "./format.ts";
import { formatCents } from "@finapp/shared/money";
import {
  accountChoice,
  columnNames,
  mappingComplete,
  previewRows,
  saveRequest,
  skippedText,
  summaryText,
  useImportFile,
  type AccountDraft,
  type PreviewRow,
  type RowEdits,
} from "./import-form.ts";

/** How many preview rows each "Show more" adds. */
const PAGE = 100;
/** The column choice before the user has made one, when none could be guessed. */
const BLANK_MAPPING: CsvMapping = { headerRow: -1, date: -1, description: -1, amount: { kind: "single", column: -1, positiveIs: "in" } };
const TYPE_LABELS: Record<Account["type"], string> = { checking: "Checking", savings: "Savings", credit: "Credit card", loan: "Loan" };

// FACTORY:BEGIN account-fields
/**
 * A fragment of labelled controls (label text wraps the control, so it is the accessible name):
 * - "Account" <select value={selected}>: one option per imported account, value its id, text
 *   "<name> (<institution>)", then value "new", text "New account";
 * - only when selected is "new": "Name" and "Bank" text inputs (maxLength 60) and a "Type" select
 *   with the TYPE_LABELS options;
 * - a text input (inputMode "decimal") labelled "Amount owed now" if the type (of the selected
 *   account, or draft.type when new) is "credit" or "loan", else "Balance now".
 * Each control calls onChange with draft and its one field replaced (the account select sets
 * `choice`).
 */
function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END account-fields

// FACTORY:BEGIN csv-controls
/**
 * <div className="import-form"> with labelled selects, values being column indexes and option texts
 * from columnNames(records, mapping.headerRow):
 * - "Date column" (first option value -1, "Choose...");
 * - "Description column" (first option value -1, "None");
 * - "Amounts are in": value "single" "One column", or "split" "Separate out and in columns".
 *   Changing it sets amount to { kind: "single", column: -1, positiveIs: "in" } or { kind:
 *   "split", out: -1, in: -1 };
 * - single: "Amount column" (first option -1 "Choose...") and "Positive amounts are" with options
 *   "in" "money in" and "out" "money out";
 * - split: "Money out column" and "Money in column" (first option -1 "Choose...").
 * Each change calls onChange with a new mapping; `mapping` is not changed.
 */
function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END csv-controls

// FACTORY:BEGIN preview-table
/**
 * <div className="table-scroll" tabIndex={0}> with a <table aria-label="Statement preview">: header cells
 * Import, Date, Description, Amount, Direction, then the first `shown` rows. For row i (number
 * n = i + 1):
 * - <input type="checkbox" aria-label="Import row <n>" checked={row.ticked}>, onTick(i, checked);
 * - formatDay(row.date);
 * - row.description as React text, followed, when row.duplicate, by
 *   <span className="import-duplicate">Already imported?</span>;
 * - formatCents(Math.abs(row.amountCents)) in a cell with className "amount";
 * - <select aria-label="Direction of row <n>"> with "in" "money in" and "out" "money out", showing
 *   the sign of amountCents; a change calls onFlip(i), which reverses it.
 * When rows.length > shown, after the table: <button type="button">Show more</button> calling
 * onMore.
 */
function PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END preview-table

// FACTORY:BEGIN past-imports
/**
 * null when there are no imports. Else a fragment: <h3>Past imports</h3>,
 * <p className="note">Removing an import also removes the labels of its transactions.</p> and a
 * <ul> with one <li> per import: the text "<account name> (<institution>), <formatDay from> to
 * <formatDay to>, <count> transactions" ("1 transaction" for one; "Unknown account" if the
 * account is not in `accounts`) and <button type="button" aria-label="Remove import into <account
 * name>, <formatDay from> to <formatDay to>" aria-disabled={saving ? "true" : undefined}>Remove
 * </button>, which calls onRemove(importId).
 */
function PastImports({ imports, accounts, saving, onRemove }: { imports: ImportSummary[]; accounts: Account[]; saving: boolean; onRemove: (importId: string) => void }): ReactElement | null {
  throw new Error("not implemented");
}
// FACTORY:END past-imports

// FACTORY:BEGIN import-section
/**
 * <section aria-labelledby={id}> (useId) with <h2 id={id}>Import</h2>, then in order:
 * 1. <div className="import-form"> with AccountFields and <label>Statement file <input
 *    type="file" accept=".csv,.pdf"></label> (give the input a `key` that changes on reset, so it
 *    empties). Choosing calls choose(files?.[0] ?? null) and clears the messages.
 * 2. CSV file: <CsvControls> with mapping = the user's mapping, or guessCsvMapping(records, type),
 *    or BLANK_MAPPING. PDF file: <label>Statement end date <input type="date"></label> with value
 *    the user's date, or guessStatementEnd(lines, today) ?? today (today: the local date as
 *    YYYY-MM-DD; a cleared input goes back to that).
 * 3. While loading: <p role="status">Reading the file...</p>.
 * 4. With a file, rows are read on every render: CSV csvRows(records, mapping) when
 *    mappingComplete(mapping); PDF statementRows(lines, type, end date). `type` is the selected
 *    account's type, or draft.type when new. A problem is shown in <p role="alert">:
 *    CSV with incomplete mapping: "Choose the date and amount columns."; no rows: "No
 *    transactions were found in that file."; over MAX_IMPORT_ROWS: "That file has more than 5,000
 *    transactions. Split it into smaller files.". skippedText(skippedLines), if not "", in a
 *    <p className="note">. With rows and no problem: <p>{summaryText(preview)}</p>, PreviewTable
 *    and <button type="button">Import <n> transactions</button> (n = ticked rows, "1 transaction"
 *    for one; aria-disabled "true" while saving).
 *    preview = previewRows(rows, existing, edits), existing = the overview's transactions of the
 *    selected account (none when new) except ids starting "import-<importId>-".
 * 5. <p role="alert"> for the file hook's error and for the error saveRequest returned.
 * 6. <p role="status">Imported <n> transactions.</p> after a finished import.
 * 7. <p className="note">Transfers and card payments count as money in or out until labeled.</p>
 * 8. <PastImports imports={listImports(overview.transactions)} accounts={overview.accounts}>,
 *    whose onRemove calls onChange("/api/import/remove", { importId }) unless saving.
 * State: AccountDraft (starts {choice: "", name: "", bank: "", type: "checking", balance: ""});
 * selected = accountChoice(draft.choice, imported accounts). The row edits, the number shown
 * (PAGE, plus PAGE per "Show more"), the form error and the sent import. The edits and number
 * shown are reset whenever the file, mapping, end date, selected account or type changes; the
 * user's mapping and end date are reset for a new file.
 * Clicking Import: nothing while saving. saveRequest(importId, draft, selected account or null,
 * preview): an error is shown and nothing sent; else remember {importId, count} and call
 * onChange("/api/import/save", body).
 * When the overview has a transaction whose id starts "import-<sent importId>-" (in an effect):
 * clear() the file, reset the draft, mapping, date, edits and error, show "Imported <count>
 * transactions." ("1 transaction" for one), and forget the sent import. Choosing a new file hides
 * that message.
 * Bank text is only ever rendered as React text. No inline styles.
 */
export function ImportSection({ token, overview, saving, onChange, onLocked }: { token: string; overview: Overview; saving: boolean; onChange: Change; onLocked: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END import-section
