# 017: Statement import

## Goal

The user adds transactions from a bank Plaid can't reach by choosing a CSV or PDF statement in the dashboard, checking what was read, and
importing it into an account made for that bank. Everything else (labels, cash flow, forecast, charts, export) then includes it.

## Scope

**In:** CSV files; PDF statements that contain text; a preview the user corrects before anything is saved; accounts created by import; marking likely
duplicates; removing an import; docs. Build and test CSV end to end first, then PDF.

**Out:** scanned PDFs (OCR) and password-protected PDFs; OFX, QFX and Excel; importing into Plaid or sample accounts; an agent tool; saved column choices; keeping the
statement file; currencies other than USD; day-first dates; importing debts' rates; a production data set (next backlog items).

## Approach

Repo conventions apply: ESM, `.ts` import extensions, tests beside the code, integer cents, never `-0`, inputs never changed, plain `<` sorting, `Object.hasOwn` or `Map` for
keys from bank text, no zod or inline styles in the web bundle. CSV is read in the browser. For PDF, the server only turns the file into text lines; shared code reads the rows.

### Reading: `packages/shared/src/statement.ts` (new, exported as `./statement`, pure, no zod, no Node imports)

```ts
export const MAX_IMPORT_ROWS = 5000;
export type ImportRow = { date: string; description: string; amountCents: number };   // app signs: out negative
export type ReadResult = { rows: ImportRow[]; skippedLines: number[] };               // 1-based, ascending
export type ParsedAmount = { cents: number; explicit: "in" | "out" | null };          // cents keeps the written sign
export function parseStatementAmount(text: string): ParsedAmount | null;
export function parseStatementDate(text: string): string | null;                      // to YYYY-MM-DD
export function parseCsv(text: string): { line: number; cells: string[] }[];
export type CsvMapping = { headerRow: number; date: number; description: number;      // indexes; headerRow -1 = none
  amount: { kind: "single"; column: number; positiveIs: "in" | "out" } | { kind: "split"; out: number; in: number } };
export function guessCsvMapping(records: { line: number; cells: string[] }[], type: Account["type"]): CsvMapping | null;
export function csvRows(records: { line: number; cells: string[] }[], mapping: CsvMapping): ReadResult;
export function guessStatementEnd(lines: string[], today: string): string | null;
export function statementRows(lines: string[], type: Account["type"], endDate: string): ReadResult;
export function duplicateRows(rows: ImportRow[], existing: Transaction[]): boolean[]; // one per row
export function isImportedAccount(accountId: string): boolean;                        // starts with "import-account-"
export function listImports(transactions: Transaction[]): { importId: string; accountId: string; count: number; from: string; to: string }[];
```

- **Amounts:** trimmed; optional `$`, comma groups of three or plain digits, optional `.` and 1 or 2 digits. Negative is a leading or trailing `-` or `−`, or parentheses; a leading `+` is
  allowed. A final `CR` sets `explicit: "in"`, `DR` `"out"`. `$` may be before or after the sign. Anything else, or over 1,000,000,000 cents, is null. No float arithmetic.
- **Dates:** `YYYY-MM-DD` (alone or followed by a space or `T` and a time), `M/D/YYYY`, `M/D/YY` (20YY), and both with `-`. Must be real calendar dates; else null.
- **`parseCsv`:** drops a BOM; quoted cells with `""`, commas and line breaks; CRLF, LF or CR; the delimiter is whichever of `,` `;` tab occurs most outside quotes in the first non-blank
  line (`,` on a tie). Blank lines are dropped; `line` is where the record starts. An unclosed quote runs to the end; never throws.
- **`guessCsvMapping`:** the header is the first of the first 20 records with a date name and either an amount name or both split names, compared trimmed and in lower case. Names in order of
  preference: date `transaction date`, `trans. date`, `date`, `posting date`, `posted date`, `post date`; description `description`, `payee`, `merchant`, `name`, `memo`, `details`; amount `amount`,
  `transaction amount`; out `debit`, `withdrawal`, `withdrawals`, `money out`; in `credit`, `deposit`, `deposits`, `money in`. Split wins if both are there. No header: from the first record, the first
  column that is a date, the first other column that is an amount, and the remaining column with the longest text. A missing description is the column of the longest text not already used. No
  date or amount: null. `positiveIs` is `"out"` only for a credit or loan account where more than half of the nonzero amounts are positive; else `"in"`.
- **`csvRows`:** records after the header. `explicit` decides the sign when set (absolute value); else a single column follows `positiveIs`; in a split, the nonzero cell of the two is used, as an absolute value.
  Skipped (line listed): no valid date, no amount, zero, or both split cells nonzero. Descriptions have control characters replaced by spaces, whitespace collapsed, are trimmed and cut to 200 code points.
- **`statementRows`:** a transaction line starts with a date (`M/D`, `M/D/YY`, `M/D/YYYY`, `Jan 5`, `Jan 5, 2026`), then optionally a second date (ignored), then text, then one or more money amounts with exactly
  two decimals at the end. The first of those final amounts is the amount; the last, if there are several, is the running balance. A date with no year gets the latest year that puts it on or before `endDate`.
  Direction is the first that applies: `CR`/`DR`; a minus or parentheses (out for checking and savings, **in** for credit and loan); the balance change since the previous row equals plus or minus the amount;
  the section heading; else out. A heading is a line without a leading date or an amount: `deposits`, `credits`, `additions`, `payments received`, `refunds` mean in; `withdrawals`, `debits`, `checks`, `purchases`, `fees`,
  `interest charged` mean out; both or neither leave the section unchanged. Only lines that start with a date but give no row are in `skippedLines`. Text on following lines is ignored.
- **`guessStatementEnd`:** the second date of the first `<full date> - <full date>`, `to` or `through` range; else the latest full date in the text no later than `today` plus 60 days; else null (the dashboard uses today).
- **`duplicateRows`:** matches by date and amount, each existing transaction covering at most one row (two equal rows and one existing: only the first is true).
- **`listImports`:** groups ids of the form `import-<uuid>-<n>`; newest `to` first, then importId.

### Server

- `pdf-text.ts`: `readPdfLines(bytes: Buffer): Promise<string[]>` runs `pdf-worker.ts` in a `node:worker_threads` Worker with `env: {}`, a 512 MB heap limit, and termination after 20 seconds or on failure. The worker uses **`unpdf`** (new server
  dependency, exact version; PDF.js without native modules). Per page, in order, text items whose baselines are within 2 points form a line, top to bottom, left to right; a gap of 8 points or more is a tab, a smaller visible gap a space.
  `ChangeError` 400, never with file text: not starting with `%PDF-` or unreadable `That file isn't a PDF the app can read.`; password `That PDF is protected by a password. Save a copy without one, or use CSV.`; no text
  `That PDF has no text in it, so it may be a scan. Try CSV.`; over 100 pages `That PDF has more than 100 pages.`; time or memory `Reading that PDF took too long. Try CSV.`
- `POST /api/import/pdf`: the raw file as the body, at most 10 MiB (else 413), replies `{ "lines": string[] }`. It writes nothing, runs outside `enqueue` and doesn't raise the revision.
- `imports.ts` (new), each inside `enqueue`, reading everything before the first write:
  - `POST /api/import/save`, `saveImportInput` in `agent-inputs.ts`: `{ importId: uuid, account: { kind: "existing", id, balanceCents: int | null } | { kind: "new", name, institution, type, balanceCents: int }, rows: ImportRow[] }`. Strict; 1 to 5000
    rows; name and institution 1 to 60 characters unchanged by `cleanBankText`; dates from 1990-01-01; row amounts nonzero; amounts within ±1,000,000,000; descriptions at most 200 code points. This path alone allows a 2 MiB body.
  - An existing account must exist and pass `isImportedAccount`, else 404 `That account wasn't created by an import.` A new one gets id `import-account-<importId>` and a null credit limit. A given balance replaces the stored one; null keeps it.
  - Transactions are `import-<importId>-<index>`, `merchant` equal to the description or null if empty, `pending` false. Write the accounts, then the months from `changedMonths`, removing this importId's earlier rows, so
    repeating or retrying a save never doubles it.
  - `POST /api/import/remove` `{ importId }`: no such transactions is 404 `That import no longer exists.` Else it removes their labels, then their account if it is an imported one left with no transactions, then the transactions.
  - Both reply with the overview. All three paths need the dashboard's token (the agent's is 401), accept POST only, and follow the existing order of checks, `no-store` and error forms.

### Dashboard: `packages/web/src/ImportSection.tsx`, `load.ts`

- `ImportSection({ token, overview, saving, onChange, onLocked })` is the last child of `Dashboard`, shown even when there is no data. `<h2>Import</h2>`; an account select (imported accounts, then `New account`, the default when there are none); for a new one Name, Bank,
  Type; `Balance now` (`Amount owed now` for cards and loans, stored negative), required for a new account, optional otherwise; a file input accepting `.csv,.pdf`. A file is a PDF if its first bytes are `%PDF-`, else CSV.
- CSV shows selects for the date, description and amount columns (or separate out and in columns) and `Positive amounts are` money in / money out, preset from the guess. PDF shows `Statement end date`. Changing any of them, or the account, reads the rows again.
- Preview: `<n> transactions, <in> in, <out> out` for ticked rows; the skipped line numbers (first 10, then `and <n> more`); a table with a checkbox, date, description, amount and a money in / money out select per row, 100 at a time with `Show more`.
  Rows from `duplicateRows` against that account (ignoring this importId) start unticked and are marked `Already imported?`. Text is only ever rendered as React text.
- `Import <n> transactions` sends the ticked rows with an importId made once per chosen file. When the overview contains that importId, the form resets and says `Imported <n> transactions.` No rows, over 5000 rows, a CSV over 10 MiB or one with
  no guess and no columns chosen each give a clear message and no request. `loadPdfLines(token, file)` in `load.ts` follows `postChange`'s rules and never rejects.
- Under the form: transfers and card payments count as money in or out until labeled. Past imports are listed with account, dates, count and `Remove`, and the text says removing also removes their labels.
- In sample, when an imported account exists, the note reads `Showing sample data. The accounts and transactions are made up, except those you imported. Running npm run sample-data deletes your imports.` In sandbox, the existing text gains `, except those you imported.`

### Agent and docs

- No new tool or permission. The MCP `NOTICE` starts `Test data: these accounts and transactions are made up, except those the user imported.`
- README: an "Import a statement" part covering the above, its limits, that imports go into the set in use, that `npm run sample-data` deletes them, and that Claude can read imported transactions, which go to Anthropic. `docs/architecture.md`: the routes, id
  forms, PDF worker and limits, and that the agent can't import. Update route counts in comments.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the notice text, the new section and route counts.
- **AC2** Amount and date tests cover every form listed, and reject `1,23`, `1.234`, `abc`, an empty text, `2026-02-30` and `13/01/2026`.
- **AC3** CSV tests cover quotes, line breaks in cells, each delimiter, BOM, a preamble before the header, no header, split columns, a card file with positive purchases, `CR`, and skipped line numbers.
- **AC4** Statement tests cover a checking statement with sections, one with running balances, a card statement with negative payments, two dates, a December to January statement, and ignored summary lines.
- **AC5** Duplicate tests cover equal rows, a partial match and overlapping files. `listImports` ignores other ids.
- **AC6** PDF tests build small PDFs in code, use the real worker, and check lines and tabs, and each error: not a PDF, password (a fixture or a stubbed reader error), no text, over 100 pages, timeout (injectable limit).
- **AC7** HTTP tests cover the three routes: success, missing token, agent token, wrong Host or Origin, GET (405), 413, bad input without echo; that the PDF route writes nothing and leaves the revision; and that other routes keep the 256 KiB limit.
- **AC8** Saving twice with one importId stores the rows once; an existing rule labels imported rows; a Plaid or sample account is refused; a damaged file changes nothing; a bank sync leaves imported accounts and transactions as they were.
- **AC9** Removing an import deletes exactly its transactions and labels, and its account only when left empty.
- **AC10** Dashboard tests cover CSV from file to request, changing columns and the sign, unticked duplicates, flipping a row, new and existing accounts, PDF through a stubbed fetch, errors, 401, the empty dashboard, removal and both notes.
- **AC11** The web bundle has no zod and no PDF library. `unpdf` is the only new dependency. Tests use only made-up data and temporary data directories.
- **AC12** README.md and `docs/architecture.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **"CSV, then PDF" is one job in that order**, sharing one preview and one save.
- **Dashboard only.** Import changes bank records, so the agent gets no tool; the preview is the user's approval.
- **Imports go into the active set** (sample or sandbox), because a production set doesn't exist yet. The notes say what is made up and what `npm run sample-data` deletes.
- **Only accounts created by import accept imports**, so a file can't double what Plaid already syncs.
- **PDF reading is best effort.** Layouts differ by bank and there are no per-bank rules; the preview, sign select and end date are how mistakes are caught. Real statements remain a manual check.
- **Duplicates are only suggested**, because two equal purchases on one day are possible, and CSV and PDF describe the same purchase differently.
- **Balances are typed by the user**, since a file may be old or have none.
- **Removing an import is included**, because a wrong import could otherwise only be fixed by editing data files.
- **The description is also the merchant**, so rules and recurring detection work. Descriptions that vary, such as ones with a store number, need a rule each.
- **`unpdf` is a new dependency** because decoding PDF fonts by hand isn't reasonable. If the current version lacks text positions or needs native modules, use `pdfjs-dist`'s legacy build, pinned, and record it in `build.md`. The worker limits time and memory but is not a security sandbox.
