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
 * Every label has a space, {" "}, between its text and its control.
 * Each control calls onChange with draft and its one field replaced (the account select sets
 * `choice`).
 */
function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {
  const acctType = selected === "new" ? draft.type : imported.find((a) => a.id === selected)?.type ?? "checking";
  const isCreditOrLoan = acctType === "credit" || acctType === "loan";

  const setChoice = (choice: string) => onChange({ ...draft, choice });
  const setName = (name: string) => onChange({ ...draft, name });
  const setBank = (bank: string) => onChange({ ...draft, bank });
  const setType = (type: Account["type"]) => onChange({ ...draft, type, balance: "" });
  const setBalance = (balance: string) => onChange({ ...draft, balance });

  return (
    <>
      <label>
        Account{" "}
        <select value={selected} onChange={(e) => setChoice(e.target.value)}>
          {imported.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.institution})
            </option>
          ))}
          <option value="new">New account</option>
        </select>
      </label>
      {selected === "new" && (
        <>
          <label>
            Name{" "}
            <input type="text" maxLength={60} value={draft.name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Bank{" "}
            <input type="text" maxLength={60} value={draft.bank} onChange={(e) => setBank(e.target.value)} />
          </label>
          <label>
            Type{" "}
            <select value={draft.type} onChange={(e) => setType(e.target.value as Account["type"])}>
              {Object.entries(TYPE_LABELS).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        {isCreditOrLoan ? "Amount owed now" : "Balance now"}{" "}
        <input type="text" inputMode="decimal" value={draft.balance} onChange={(e) => setBalance(e.target.value)} />
      </label>
    </>
  );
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
 * Every label has a space, {" "}, between its text and its control.
 * Each change calls onChange with a new mapping; `mapping` is not changed.
 */
function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {
  const names = columnNames(records, mapping.headerRow);

  const colOptions = (firstText: string, firstValue: number) => (
    <>
      <option value={firstValue}>{firstText}</option>
      {names.map((name, i) => (
        <option key={i} value={i}>
          {name}
        </option>
      ))}
    </>
  );

  const setAmount = (amount: CsvMapping["amount"]) => onChange({ ...mapping, amount });
  const setDate = (date: number) => onChange({ ...mapping, date });
  const setDescription = (description: number) => onChange({ ...mapping, description });

  const amount = mapping.amount;

  return (
    <div className="import-form">
      <label>
        Date column{" "}
        <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>
          {colOptions("Choose...", -1)}
        </select>
      </label>
      <label>
        Description column{" "}
        <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>
          {colOptions("None", -1)}
        </select>
      </label>
      <label>
        Amounts are in{" "}
        <select value={amount.kind} onChange={(e) => setAmount(e.target.value === "split" ? { kind: "split", out: -1, in: -1 } : { kind: "single", column: -1, positiveIs: "in" })}>
          <option value="single">One column</option>
          <option value="split">Separate out and in columns</option>
        </select>
      </label>
      {amount.kind === "single" ? (
        <>
          <label>
            Amount column{" "}
            <select value={amount.column} onChange={(e) => setAmount({ ...amount, column: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
          <label>
            Positive amounts are{" "}
            <select value={amount.positiveIs} onChange={(e) => setAmount({ ...amount, positiveIs: e.target.value as "in" | "out" })}>
              <option value="in">money in</option>
              <option value="out">money out</option>
            </select>
          </label>
        </>
      ) : (
        <>
          <label>
            Money out column{" "}
            <select value={amount.out} onChange={(e) => setAmount({ ...amount, out: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
          <label>
            Money in column{" "}
            <select value={amount.in} onChange={(e) => setAmount({ ...amount, in: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
        </>
      )}
    </div>
  );
}
// FACTORY:END csv-controls

// FACTORY:BEGIN preview-table
/**
 * <div className="table-scroll" tabIndex={0}> with a <table aria-label="Statement preview">: header cells
 * Import, Date, Description, Amount (with className "amount"), Direction, then the first `shown` rows. For row i (number
 * n = i + 1):
 * - <input type="checkbox" aria-label="Import row <n>" checked={row.ticked}>, onTick(i, checked);
 * - formatDay(row.date) in a cell with className "date";
 * - in a cell with className "name-cell", row.description as React text, followed, when row.duplicate, by
 *   <span className="import-duplicate">Already imported?</span>;
 * - formatCents(Math.abs(row.amountCents)) in a cell with className "amount";
 * - <select aria-label="Direction of row <n>"> with "in" "money in" and "out" "money out", showing
 *   the sign of amountCents; a change calls onFlip(i), which reverses it.
 * When rows.length > shown, after that div (not inside it; return a fragment):
 * <button type="button">Show more</button> calling onMore.
 */
function PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {
  return (
    <>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Statement preview">
          <thead>
            <tr>
              <th>Import</th>
              <th>Date</th>
              <th>Description</th>
              <th className="amount">Amount</th>
              <th>Direction</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((row, i) => {
              const n = i + 1;
              const direction = row.amountCents >= 0 ? "in" : "out";
              return (
                <tr key={i}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Import row ${n}`}
                      checked={row.ticked}
                      onChange={(e) => onTick(i, e.target.checked)}
                    />
                  </td>
                  <td className="date">{formatDay(row.date)}</td>
                  <td className="name-cell">
                    {row.description}
                    {row.duplicate && <span className="import-duplicate">Already imported?</span>}
                  </td>
                  <td className="amount">{formatCents(Math.abs(row.amountCents))}</td>
                  <td>
                    <select
                      aria-label={`Direction of row ${n}`}
                      value={direction}
                      onChange={(e) => {
                        if (e.target.value !== direction) {
                          onFlip(i);
                        }
                      }}
                    >
                      <option value="in">money in</option>
                      <option value="out">money out</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > shown && <button type="button" onClick={onMore}>Show more</button>}
    </>
  );
}
// FACTORY:END preview-table

// FACTORY:BEGIN past-imports
/**
 * null when there are no imports. Else a fragment: <h3>Past imports</h3>,
 * <p className="note">Removing an import also removes the labels of its transactions.</p> and a
 * <ul className="rules"> with one <li key={importId}> per import, holding:
 * - <span>"<account name> (<institution>), <formatDay from> to <formatDay to>, <count>
 *   transactions"</span> ("1 transaction" for one; "Unknown account" if not in `accounts`);
 * - normally <button type="button" aria-label="Remove import into <name>, <from> to <to>"
 *   aria-disabled={saving ? "true" : undefined}>Remove</button> (no spaces inside the button's
 *   text). Clicking it does not remove: it asks, unless saving;
 * - while asking (this import only), instead of that button: <span>Remove <count> transactions
 *   and their labels?</span> ("Remove 1 transaction and its labels?" for one),
 *   <button type="button" aria-label="Confirm removing import into <name>, <from> to <to>"
 *   aria-disabled={saving ? "true" : undefined}>Remove</button> which, unless saving, calls
 *   onRemove(importId) and stops asking, and <button type="button" autoFocus
 *   aria-label="Cancel removing import into <name>, <from> to <to>">Cancel</button> which stops
 *   asking. After Cancel the first "Remove" button gets the focus back (its autoFocus is true
 *   for the import just cancelled).
 * State (useState): the importId being asked about, or null, and the one just cancelled, or null.
 * Call the hooks before returning null.
 */
function PastImports({ imports, accounts, saving, onRemove }: { imports: ImportSummary[]; accounts: Account[]; saving: boolean; onRemove: (importId: string) => void }): ReactElement | null {
  const [asking, setAsking] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);

  if (imports.length === 0) return null;

  return (
    <>
      <h3>Past imports</h3>
      <p className="note">Removing an import also removes the labels of its transactions.</p>
      <ul className="rules">
        {imports.map((imp) => {
          const account = accounts.find((a) => a.id === imp.accountId);
          const accountName = account?.name ?? "Unknown account";
          const institution = account?.institution ?? "";
          const fromFormatted = formatDay(imp.from);
          const toFormatted = formatDay(imp.to);
          const transactionText = imp.count === 1 ? "1 transaction" : `${imp.count} transactions`;

          const isAsking = asking === imp.importId;
          const isCancelled = cancelled === imp.importId;

          return (
            <li key={imp.importId}>
              <span>{accountName} ({institution}), {fromFormatted} to {toFormatted}, {transactionText}</span>{" "}
              {isAsking ? (
                <>
                  <span>{imp.count === 1 ? "Remove 1 transaction and its labels?" : `Remove ${imp.count} transactions and their labels?`}</span>
                  <button
                    type="button"
                    aria-label={`Confirm removing import into ${accountName}, ${fromFormatted} to ${toFormatted}`}
                    aria-disabled={saving ? "true" : undefined}
                    onClick={() => {
                      if (!saving) {
                        onRemove(imp.importId);
                        setAsking(null);
                      }
                    }}
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    autoFocus
                    aria-label={`Cancel removing import into ${accountName}, ${fromFormatted} to ${toFormatted}`}
                    onClick={() => {
                      setCancelled(imp.importId);
                      setAsking(null);
                    }}
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  autoFocus={isCancelled}
                  aria-label={`Remove import into ${accountName}, ${fromFormatted} to ${toFormatted}`}
                  aria-disabled={saving ? "true" : undefined}
                  onClick={() => {
                    if (!saving) {
                      setAsking(imp.importId);
                    }
                  }}
                >
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
// FACTORY:END past-imports

// FACTORY:BEGIN import-section
/**
 * <section aria-labelledby={id}> (useId) with <h2 id={id}>Import</h2>, then in order:
 * 1. <div className="import-form"> with AccountFields and <label>Statement file <input
 *    type="file" accept=".csv,.pdf"></label> (give the input a `key` that changes on reset, so it
 *    empties; it changes ONLY after a finished import, never when a file is
 *    chosen, so the input keeps the file's name and the focus). Choosing calls choose(files?.[0] ?? null) and clears the messages.
 * 2. CSV file: <CsvControls> with mapping = the user's mapping, or guessCsvMapping(records, type),
 *    or BLANK_MAPPING. PDF file: <div className="import-form"><label>Statement end date <input type="date"></label></div> with value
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
 *    and, in its own <div className="import-form import-submit"> so it never touches "Show more",
 *    <button type="button">Import <n> transactions</button> (n = ticked rows, "1 transaction"
 *    for one; aria-disabled "true" while saving).
 *    preview = previewRows(rows, existing, edits), existing = the overview's transactions of the
 *    selected account (none when new) except ids starting "import-<importId>-".
 * 5. <p role="alert"> for the file hook's error and for the error saveRequest returned.
 * 6. <p role="status">Imported <n> transactions.</p> after a finished import.
 * 7. <p className="note">Transfers and card payments count as money in or out until labeled.</p>
 * 8. <PastImports imports={listImports(overview.transactions)} accounts={overview.accounts}>,
 *    whose onRemove calls onChange("/api/import/remove", { importId }) unless saving.
 * State: AccountDraft (starts {choice: "", name: "", bank: "", type: "checking", balance: ""});
 * onTick and onFlip start a row without an edit from {} and set only their own field, so a row
 * the user never ticked keeps following previewRows (a flip must not tick it).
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
  const id = useId();
  const { file, loading, error: fileError, choose, clear } = useImportFile(token, onLocked);

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };

  const [draft, setDraft] = useState<AccountDraft>({ choice: "", name: "", bank: "", type: "checking", balance: "" });
  const [edits, setEdits] = useState<RowEdits>(new Map());
  const [shown, setShown] = useState(PAGE);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentImport, setSentImport] = useState<{ importId: string; count: number } | null>(null);
  const [userMapping, setUserMapping] = useState<CsvMapping | null>(null);
  const [userEndDate, setUserEndDate] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const imported = overview.accounts.filter((a) => isImportedAccount(a.id));
  const selected = accountChoice(draft.choice, imported);
  const selectedAccount = selected === "new" ? null : overview.accounts.find((a) => a.id === selected) ?? null;
  const type = selected === "new" ? draft.type : (selectedAccount?.type ?? "checking");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    choose(f);
    setFormError(null);
    setSentImport(null);
    setDone(null);
    setUserMapping(null);
    setUserEndDate("");
  };

  const mapping = userMapping ?? (file?.kind === "csv" ? guessCsvMapping(file.records, type) : null) ?? BLANK_MAPPING;
  const endDate = userEndDate || (file?.kind === "pdf" ? guessStatementEnd(file.lines, today()) : null) || today();

  const resetKey2 = `${file?.importId ?? ""}-${JSON.stringify(mapping)}-${endDate}-${selected}-${type}`;

  useEffect(() => {
    setEdits(new Map());
    setShown(PAGE);
  }, [resetKey2]);

  useEffect(() => {
    if (sentImport) {
      const hasTransaction = overview.transactions.some((t) => t.id.startsWith(`import-${sentImport.importId}-`));
      if (hasTransaction) {
        clear();
        setDraft({ choice: "", name: "", bank: "", type: "checking", balance: "" });
        setUserMapping(null);
        setUserEndDate("");
        setEdits(new Map());
        setFormError(null);
        setDone(`Imported ${sentImport.count} ${sentImport.count === 1 ? "transaction" : "transactions"}.`);
        setSentImport(null);
        setResetKey((k) => k + 1);
      }
    }
  }, [sentImport, overview.transactions, clear]);

  let rows: ReadResult["rows"] = [];
  let preview: PreviewRow[] = [];
  let problem: string | null = null;
  let skippedLines: number[] = [];

  if (file) {
    if (file.kind === "csv") {
      if (mappingComplete(mapping)) {
        const result = csvRows(file.records, mapping);
        rows = result.rows;
        skippedLines = result.skippedLines;
      }
    } else {
      const result = statementRows(file.lines, type, endDate);
      rows = result.rows;
      skippedLines = result.skippedLines;
    }

    if (file.kind === "csv" && !mappingComplete(mapping)) {
      problem = "Choose the date and amount columns.";
    } else if (rows.length === 0) {
      problem = "No transactions were found in that file.";
    } else if (rows.length > MAX_IMPORT_ROWS) {
      problem = "That file has more than 5,000 transactions. Split it into smaller files.";
    }

    if (!problem) {
      const existing = selected === "new" ? [] : overview.transactions.filter((t) => t.accountId === selected && !t.id.startsWith(`import-${file.importId}-`));
      preview = previewRows(rows, existing, edits);
    }
  }

  const tickedCount = preview.filter((r) => r.ticked).length;
  const transactionWord = tickedCount === 1 ? "transaction" : "transactions";

  const handleImport = () => {
    if (saving || !file) return;

    setFormError(null);
    const result = saveRequest(file.importId, draft, selectedAccount, preview);
    if ("error" in result) {
      setFormError(result.error);
      return;
    }

    setSentImport({ importId: file.importId, count: tickedCount });
    onChange("/api/import/save", result.body);
  };

  return (
    <section aria-labelledby={id}>
      <h2 id={id}>Import</h2>
      <div className="import-form">
        <AccountFields imported={imported} selected={selected} draft={draft} onChange={setDraft} />
        <label>
          Statement file{" "}
          <input
            type="file"
            accept=".csv,.pdf"
            key={resetKey}
            onChange={handleFileChange}
          />
        </label>
      </div>
      {file?.kind === "csv" && (
        <div>
          <CsvControls
            records={file.records}
            mapping={mapping}
            onChange={setUserMapping}
          />
        </div>
      )}
      {file?.kind === "pdf" && (
        <div className="import-form">
          <label>
            Statement end date{" "}
            <input
              type="date"
              value={endDate}
              onChange={(e) => setUserEndDate(e.target.value)}
            />
          </label>
        </div>
      )}
      {loading && <p role="status">Reading the file...</p>}
      {file && (
        <>
          {problem && <p role="alert">{problem}</p>}
          {skippedText(skippedLines) && <p className="note">{skippedText(skippedLines)}</p>}
          {preview.length > 0 && !problem && (
            <>
              <p>{summaryText(preview)}</p>
              <PreviewTable rows={preview} shown={shown} onTick={(index, ticked) => {
                setEdits((prev) => {
                  const next = new Map(prev);
                  const edit = next.get(index) ?? {};
                  next.set(index, { ...edit, ticked });
                  return next;
                });
              }} onFlip={(index) => {
                setEdits((prev) => {
                  const next = new Map(prev);
                  const edit = next.get(index) ?? {};
                  next.set(index, { ...edit, flipped: !edit.flipped });
                  return next;
                });
              }} onMore={() => setShown((s) => s + PAGE)} />
              <div className="import-form import-submit">
                <button type="button" aria-disabled={saving ? "true" : undefined} onClick={handleImport}>
                  Import {tickedCount} {transactionWord}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {fileError && <p role="alert">{fileError}</p>}
      {formError && <p role="alert">{formError}</p>}
      {done && <p role="status">{done}</p>}
      <p className="note">Transfers and card payments count as money in or out until labeled.</p>
      <PastImports imports={listImports(overview.transactions)} accounts={overview.accounts} saving={saving} onRemove={(importId) => {
        if (!saving) {
          onChange("/api/import/remove", { importId });
        }
      }} />
    </section>
  );
}
// FACTORY:END import-section
