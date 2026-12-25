target: packages/web/src/ImportSection.tsx
markers: past-imports, import-section

## Current code

```ts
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
  if (imports.length === 0) return null;

  return (
    <>
      <h3>Past imports</h3>
      <p className="note">Removing an import also removes the labels of its transactions.</p>
      <ul>
        {imports.map((imp) => {
          const account = accounts.find((a) => a.id === imp.accountId);
          const accountName = account?.name ?? "Unknown account";
          const institution = account?.institution ?? "";
          const fromFormatted = formatDay(imp.from);
          const toFormatted = formatDay(imp.to);
          const transactionText = imp.count === 1 ? "1 transaction" : `${imp.count} transactions`;

          return (
            <li key={imp.importId}>
              {accountName} ({institution}), {fromFormatted} to {toFormatted}, {transactionText}{" "}
              <button
                type="button"
                aria-label={`Remove import into ${accountName}, ${fromFormatted} to ${toFormatted}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={() => onRemove(imp.importId)}
              >
                Remove 
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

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
    setResetKey((k) => k + 1);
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
        <label>
          Statement end date{" "}
          <input
            type="date"
            value={endDate}
            onChange={(e) => setUserEndDate(e.target.value)}
          />
        </label>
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
                  const edit = next.get(index) ?? { ticked: true, flipped: false };
                  next.set(index, { ...edit, ticked });
                  return next;
                });
              }} onFlip={(index) => {
                setEdits((prev) => {
                  const next = new Map(prev);
                  const edit = next.get(index) ?? { ticked: true, flipped: false };
                  next.set(index, { ...edit, flipped: !edit.flipped });
                  return next;
                });
              }} onMore={() => setShown((s) => s + PAGE)} />
              <button type="button" aria-disabled={saving ? "true" : undefined} onClick={handleImport}>
                Import {tickedCount} {transactionWord}
              </button>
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
```

## Diagnosis and fixes

past-imports: rewrite to the doc comment: <ul className="rules">, description in a <span>, a two-step confirm with useState (hooks before `return null`), autoFocus on Cancel, autoFocus={cancelled === imp.importId} on the first Remove button, and the button text exactly "Remove" (it has a trailing space now).
import-section:
1. onTick and onFlip start a missing edit as `{ ticked: true, flipped: false }`, so flipping an unticked duplicate ticks it. Use `const edit = next.get(index) ?? {};` then `{ ...edit, ticked }` in onTick and `{ ...edit, flipped: !edit.flipped }` in onFlip.
2. handleFileChange must not call setResetKey (it remounts the input and loses the file name and focus). Keep the setResetKey in the success effect.
3. Wrap the "Statement end date" label in <div className="import-form">, and write its text, {" "}, then the input.

## Context

ImportSummary = { importId, accountId, count, from, to }. useState is imported. No other change to import-section.

## Tests

packages/web/src/import.test.tsx: 'lists and removes an import', 'review round 1'.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
