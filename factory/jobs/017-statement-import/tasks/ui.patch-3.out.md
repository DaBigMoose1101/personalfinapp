# patch ui.patch-3

target: packages/web/src/ImportSection.tsx
markers: import-section

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `ImportSection` component in `packages/web/src/ImportSection.tsx`.
The marker is `import-section`.

Let's look at the diagnosis and fixes:
1. `overview.accounts.filter((a) => isImportedAccount)` should be `overview.accounts.filter((a) => isImportedAccount(a.id))`.
2. `handleImport` must NOT call `setDone` or `setResetKey`. Keep only `setSentImport` and `onChange` after validation.
3. `successText` is just `done`; render `{done && <p role="status">{done}</p>}`.
4. In the success effect also bump `resetKey`: `setResetKey((k) => k + 1)`.
5. A CSV whose mapping is not complete must show "Choose the date and amount columns." and no other problem: `if (file.kind === "csv" && !mappingComplete(mapping)) problem = "Choose the date and amount columns."; else if (rows.length === 0) ... else if (rows.length > MAX_IMPORT_ROWS) ...`.

Let's apply these changes to the code.

Current code for `handleImport`:
```ts
  const handleImport = () => {
    if (saving || !file) return;

    setFormError(null);
    const result = saveRequest(file.importId, draft, selectedAccount, preview);
    if ("error" in result) {
      setFormError(result.error);
      return;
    }

    setDone(`Imported ${tickedCount} ${tickedCount === 1 ? "transaction" : "transactions"}.`);
    setSentImport({ importId: file.importId, count: tickedCount });
    setResetKey((k) => k + 1);
    onChange("/api/import/save", result.body);
  };
```
Fix 2 says: must NOT call `setDone` or `setResetKey`. Keep only `setSentImport` and `onChange`.
So:
```ts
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
```

Current code for `successText`:
```ts
  const successText = done || (sentImport ? `Imported ${sentImport.count} ${sentImport.count === 1 ? "transaction" : "transactions"}.` : null);
```
Fix 3 says: `successText` is just `done`; render `{done && <p role="status">{done}</p>}`.
So remove `successText` and render `{done && <p role="status">{done}</p>}`.

Current code for success effect:
```ts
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
      }
    }
  }, [sentImport, overview.transactions, clear]);
```
Fix 4 says: also bump `resetKey`: `setResetKey((k) => k + 1)`.

Current code for problem detection:
```ts
    if (rows.length === 0) {
      problem = "No transactions were found in that file.";
    } else if (rows.length > MAX_IMPORT_ROWS) {
      problem = "That file has more than 5,000 transactions. Split it into smaller files.";
    }
```
Fix 5 says:
```ts
    if (file.kind === "csv" && !mappingComplete(mapping)) {
      problem = "Choose the date and amount columns.";
    } else if (rows.length === 0) {
      problem = "No transactions were found in that file.";
    } else if (rows.length > MAX_IMPORT_ROWS) {
      problem = "That file has more than 5,000 transactions. Split it into smaller files.";
    }
```

Also fix 1: `overview.accounts.filter(isImportedAccount)` -> `overview.accounts.filter((a) => isImportedAccount(a.id))`.

Let's carefully reconstruct the component with these changes.

```tsx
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

  const imported = overview.accounts.filter((a) => isImportedAccount(a.id)); // Fix 1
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
        setResetKey((k) => k + 1); // Fix 4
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

    // Fix 5
    if (file.kind === "csv" && !mappingComplete(mapping)) {
      problem = "Choose the date and amount columns.";
    } else if (rows.length ===

### Tool write_function

```
{"marker":"import-section","code":"/**\n * <section aria-labelledby={id}> (useId) with <h2 id={id}>Import</h2>, then in order:\n * 1. <div className=\"import-form\"> with AccountFields and <label>Statement file <input\n *    type=\"file\" accept=\".csv,.pdf\"></label> (give the input a `key` that changes on reset, so it\n *    empties). Choosing calls choose(files?.[0] ?? null) and clears the messages.\n * 2. CSV file: <CsvControls> with mapping = the user's mapping, or guessCsvMapping(records, type),\n *    or BLANK_MAPPING. PDF file: <label>Statement end date <input type=\"date\"></label> with value\n *    the user's date, or guessStatementEnd(lines, today) ?? today (today: the local date as\n *    YYYY-MM-DD; a cleared input goes back to that).\n * 3. While loading: <p role=\"status\">Reading the file...</p>.\n * 4. With a file, rows are read on every render: CSV csvRows(records, mapping) when\n *    mappingComplete(mapping); PDF statementRows(lines, type, end date). `type` is the selected\n *    account's type, or draft.type when new. A problem is shown in <p role=\"alert\">:\n *    CSV with incomplete mapping: \"Choose the date and amount columns.\"; no rows: \"No\n *    transactions were found in that file.\"; over MAX_IMPORT_ROWS: \"That file has more than 5,000\n *    transactions. Split it into smaller files.\". skippedText(skippedLines), if not \"\", in a\n *    <p className=\"note\">. With rows and no problem: <p>{summaryText(preview)}</p>, PreviewTable\n *    and <button type=\"button\">Import <n> transactions</button> (n = ticked rows, \"1 transaction\"\n *    for one; aria-disabled \"true\" while saving).\n *    preview = previewRows(rows, existing, edits), existing = the overview's transactions of the\n *    selected account (none when new) except ids starting \"import-<importId>-\".\n * 5. <p role=\"alert\"> for the file hook's error and for the error saveRequest returned.\n * 6. <p role=\"status\">Imported <n> transactions.</p> after a finished import.\n * 7. <p className=\"note\">Transfers and card payments count as money in or out until labeled.</p>\n * 8. <PastImports imports={listImports(overview.transactions)} accounts={overview.accounts}>,\n *    whose onRemove calls onChange(\"/api/import/remove\", { importId }) unless saving.\n * State: AccountDraft (starts {choice: \"\", name: \"\", bank: \"\", type: \"checking\", balance: \"\"});\n * selected = accountChoice(draft.choice, imported accounts). The row edits, the number shown\n * (PAGE, plus PAGE per \"Show more\"), the form error and the sent import. The edits and number\n * shown are reset whenever the file, mapping, end date, selected account or type changes; the\n * user's mapping and end date are reset for a new file.\n * Clicking Import: nothing while saving. saveRequest(importId, draft, selected account or null,\n * preview): an error is shown and nothing sent; else remember {importId, count} and call\n * onChange(\"/api/import/save\", body).\n * When the overview has a transaction whose id starts \"import-<sent importId>-\" (in an effect):\n * clear() the file, reset the draft, mapping, date, edits and error, show \"Imported <count>\n * transactions.\" (\"1 transaction\" for one), and forget the sent import. Choosing a new file hides\n * that message.\n * Bank text is only ever rendered as React text. No inline styles.\n */\nexport function ImportSection({ token, overview, saving, onChange, onLocked }: { token: string; overview: Overview; saving: boolean; onChange: Change; onLocked: () => void }): ReactElement {\n  const id = useId();\n  const { file, loading, error: fileError, choose, clear } = useImportFile(token, onLocked);\n\n  const today = () => {\n    const d = new Date();\n    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, \"0\")}-${String(d.getDate()).padStart(2, \"0\")}`;\n  };\n\n  const [draft, setDraft] = useState<AccountDraft>({ choice: \"\", name: \"\", bank: \"\", type: \"checking\", balance: \"\" });\n  const 
```

→

```
OK: wrote 227 lines between the import-section markers; all functions written
```

## Stopped: every marker written
