# 016: Data export

## Goal

The user gets their data out as a CSV or Excel file, to keep, share or work on in a spreadsheet. They download it from the dashboard, or
ask the agent, which has the app write it to an exports folder.

## Scope

**In:** eight data sets (below), each as `.csv` or `.xlsx`; a dashboard download; an `export_data` tool; formula neutralizing; docs.

**Out:** filters, date ranges and column choices; several data sets in one file; exporting metrics, charts, estimates (forecast, spending
limit, cost cuts, payoff plans) or waiting suggestions; listing or deleting exported files in the app; import; new dependencies.

## Approach

Repo conventions apply: ESM, `.ts` import extensions, tests beside the code, integer cents, never `-0`, inputs never changed, plain `<`
sorting, labels read only through `Object.hasOwn`, a `Map` for sums keyed by bank text, no zod or inline styles in the web bundle.

### Tables: `packages/shared/src/export.ts` (new, exported as `./export`, pure, no zod, no Node imports)

```ts
export const EXPORT_DATA_SETS = ["transactions", "accounts", "debts", "cash-flow", "spending", "budgets", "goals", "rules"] as const;
export type ExportDataSet = (typeof EXPORT_DATA_SETS)[number];
export const EXPORT_FORMATS = ["csv", "xlsx"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ColumnKind = "text" | "money" | "date" | "number";  // money: integer cents; date: YYYY-MM-DD
export type Table = { columns: { name: string; kind: ColumnKind }[]; rows: (string | number | null)[][] };
export type ExportSource = {
  data: DataSet;                       // effective labels
  debts: Debt[];                       // DebtPayoff.debts
  budgets: Record<string, number>; goals: Record<string, Goal>; rules: Record<string, Category>;
};
export function exportTable(source: ExportSource, dataSet: ExportDataSet): Table;
export function exportFileName(dataSet: ExportDataSet, format: ExportFormat): string;  // "cash-flow.xlsx"
export function centsToDecimal(cents: number): string;  // -123456 -> "-1234.56", 5 -> "0.05"; integer arithmetic
export function toCsv(table: Table): string;
```

| Data set | Columns (kind; text unless stated) | Row order |
|---|---|---|
| `transactions` | Date (date), Account, Institution, Merchant, Description, Category, Amount (money), Pending (`Yes`/`No`) | date, then id, both descending |
| `accounts` | Account, Institution, Type, Balance (money), Credit limit (money) | as stored |
| `debts` | Account, Owed (money), Yearly rate % (number), Minimum payment (money) | as given |
| `cash-flow` | Month, Money in (money), Money out (money), Net (money) | `monthlyCashFlow` order |
| `spending` | Month, Category, Amount (money), Transactions (number) | month descending, amount descending, category |
| `budgets` | Category, Monthly limit (money) | category |
| `goals` | Goal, Target amount (money), Target date (date) | name |
| `rules` | Merchant, Category | merchant |

- Account and institution names and descriptions go through `cleanBankText`, merchants through `cleanMerchant`. Categories are stored names
  (`card_payment`); no label is `unlabeled`. A transaction whose account is missing has null Account and Institution. Null is an empty cell.
- `spending` sums `flowOf(...).outCents` by month and category, skipping contributions of 0, so it matches `spendingByMonth`.
- No data gives the columns and no rows. No ids are exported.
- `centsToDecimal` throws the same `RangeError` as `formatCents` for anything but a safe integer.
- **`toCsv`:** starts with a BOM (`\uFEFF`); a header line, then one line per row; commas; every line ends in `\r\n`. Money is `centsToDecimal`, numbers `String(n)`,
  dates as they are, null empty. In text cells only, a value matching `/^\s*[=+\-@＝＋－＠]/` or starting with a tab or carriage return
  gets a leading `'`. After that, a cell containing `"`, `,`, `;`, tab, `\r` or `\n` is quoted, with `"` doubled.
  Money is never prefixed, so `-12.00` stays a number.

### Excel: `packages/server/src/xlsx.ts` (new)

`toXlsx(table: Table, sheetName: string): Buffer`, written with `node:zlib` only (`crc32`, `deflateRawSync`).

- A ZIP with correct local headers, central directory and end record, a fixed 1980-01-01 timestamp (so equal tables give equal bytes), holding
  `[Content_Types].xml`, `_rels/.rels`, `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, `xl/styles.xml` and `xl/worksheets/sheet1.xml`.
- One sheet named `sheetName` (the data set's name), a bold header row, and `<cols>` widths of 28 for text and 14 for the rest.
- Text is an inline string (`t="inlineStr"`, `<t xml:space="preserve">`), never a formula, so it needs no `'`. `&`, `<`, `>` and `"` are escaped; characters XML 1.0
  forbids, and lone surrogates, become spaces. No `<f>` element is ever written.
- Money is a number cell holding `centsToDecimal` with format `#,##0.00`. A date is a serial number (days since 1899-12-30) with format `yyyy-mm-dd`; one
  before 1900-03-01 is text. A number is a plain number cell. Null writes no cell.
- More than 1,048,575 data rows throws `RangeError("Too many rows for Excel")`.

### Server: `packages/server/src/exports.ts` (new) and routes

- `agent-inputs.ts`: `exportInput = z.strictObject({ dataSet: z.enum(EXPORT_DATA_SETS), format: z.enum(EXPORT_FORMATS).default("csv") })`, both described.
- `buildExport(dir, input): Promise<{ fileName: string; contentType: string; body: Buffer; rows: number }>` reads through `readDataSet`, `readDebtPayoff` and
  `readDataFile`, only what the data set needs, and writes nothing. Content types: `text/csv; charset=utf-8` and
  `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. Too many rows becomes `ChangeError` 400
  `That is too many rows for Excel. Export it as CSV instead.`
- `saveExport(dir, input): Promise<{ dataSet; format; file: string; rows: number }>` runs in `enqueue`, builds the file and writes `<dir>/exports/<fileName>`,
  replacing an earlier one. `file` is relative, such as `exports/transactions.csv`; the reply never has a full path or file contents.
- `writeFileAtomic` accepts `string | Buffer` (folders 0700, files 0600, as now).
- `Overview` gains `exportsDir: string`, the full path `join(dir, "exports")`. It is for the dashboard only, never an agent reply. The folder is not created by reading.

| Route | Token | 200 reply |
|---|---|---|
| `GET /api/export?dataSet=...&format=...` | dashboard | the file, with its content type and `Content-Disposition: attachment; filename="<fileName>"` |
| `POST /api/agent/export-data` | agent | `saveExport`'s result |

The existing order of checks, limits, headers (`no-store`) and error forms applies. The GET rejects bad, unknown or repeated query keys with 400 `Invalid input: <path>` or
`Invalid input`, never echoing a value (reuse and export `parseQuery`). It accepts GET and HEAD only and doesn't raise the revision.

### Tool: `packages/mcp/src/server.ts`, `agent-tools.ts`, `agent/AGENTS.md`

`export_data` (`exportInput`, annotations `SAVES`, `sendChange(dataDir, "export-data", args)`), twenty tools in total. Its description says: it writes one whole data set to a
file on the user's computer; what each data set holds; there are no filters; exporting again replaces the earlier file; the reply has no data, so use the read tools for
answers; export only when the user asks; tell the user the file's name and that the dashboard shows the folder under "Export". `AGENTS.md` gets one line: export only when asked.
Chat phrase: `Exported data`.

### Dashboard: `packages/web/src/ExportSection.tsx` and `load.ts`

- `ExportSection({ token, exportsDir, onLocked })`, last in the dashboard (after `TransactionsSection`): `<h2>Export</h2>`; a `Data` select with Transactions, Accounts, Debts, Cash flow by
  month, Spending by category, Budgets, Goals, Labeling rules (values as above); a `Format` select with `CSV` and `Excel`; a `Download` button; and
  `Files your agent exports are saved in <exportsDir>. Exporting the same data again replaces the file, so copy it elsewhere before editing it.` It starts as Transactions and CSV.
- `loadExport(token, dataSet, format): Promise<{ status: "loaded"; blob: Blob } | { status: "locked" } | { status: "error"; message: string }>` in `load.ts`, with `loadOverview`'s
  rules and the token only in the header. Never rejects.
- On success, download with a temporary `<a download={exportFileName(...)}>` on an object URL, then remove the link and revoke the URL. While one is running the button has
  `aria-disabled="true"` and does nothing. Status, in a `role="status"` line: `Preparing the file...`, then `Downloaded <file name>.` An error shows its message with `role="alert"`, and
  the next download clears it. 401 calls `onLocked`.

### Docs

README: an "Export your data" part (what can be exported, where agent files go, that they are replaced and not encrypted, that long account numbers are masked, and
the `'` before formula-like CSV text), and twenty tools, eight that change things. `docs/architecture.md`: `exports/` in the data directory, the rules above, the tool names in the permission
rule, and the agent token's right to write exports. Say that `npm run sample-data` leaves `exports/` alone. Update tool and route counts in comments and test names.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the tool count, `exportsDir` and the new section.
- **AC2** Table tests check the exact columns, values and order of all eight data sets, empty data, a missing account, null merchant, limit, rate and date, unlabeled spending, a refund, and
  ids and merchants named `constructor`. For `generateSampleData("2026-12-22")`, `cash-flow` equals `monthlyCashFlow` and `spending` totals equal `spendingByMonth`.
- **AC3** CSV tests cover the BOM, CRLF, quoting of each listed character, doubled quotes, null, and `=1+1`, `+1`, `-1`, `@x`, ` =1` and `＝1` as text each prefixed, while money of -1200 is `-12.00`.
- **AC4** `centsToDecimal` tests cover 0, -0, 5, -5, 100, -123456, the largest safe integer, and a fraction (throws).
- **AC5** Excel tests unzip the bytes through the central directory, check every CRC and that all six parts are there and parse as XML, and check: `=1+1` as an inline string with no `<f>`; `<b>&"` escaped;
  a control character and a lone surrogate replaced; money -1234.56 as a styled number; 2026-12-24 as 46380; a null cell; equal bytes for equal tables; the row limit's error.
- **AC6** A 12-digit number in a description is `[number]` in both formats.
- **AC7** HTTP tests for both routes: success in both formats, the default format, missing token, the other side's token (401), wrong Host or Origin, wrong method (405), `no-store`, bad input without
  echo; for the GET also the headers, a repeated key, HEAD, nothing written and the revision unchanged; for the POST also 413.
- **AC8** The POST writes exactly `<set>/exports/<name>` with mode 0600 in a 0700 folder; its bytes equal the GET's; a second export replaces it and leaves no temporary file. `../x` as `dataSet` is 400 and
  writes nothing. The reply contains neither the data directory's path nor bank text. A damaged data file gives a 500 that names it, and an earlier export stays unchanged.
- **AC9** An SDK client lists exactly twenty tools, with `export_data` hinted as above, and exports against a running server. `agent-restrictions.test.ts` expects the twenty.
- **AC10** Dashboard tests cover the defaults, every option's request, the token only in the header, the file name, URL revoked, one request while running, the status, an error, 401, and the folder text.
- **AC11** The "no zod in the web bundle" test passes, no `package.json` gains a dependency, and tests use only temporary data directories.
- **AC12** README.md, `docs/architecture.md` and `agent/AGENTS.md` are updated as above.

## Test command

`npm test`

## Assumptions

- **"Any data set" means the stored records plus the two monthly summaries**, eight in all. Metrics, charts and estimates are results computed from them. Here "data set" isn't the sample or sandbox set; the active one is exported.
- **Whole data sets, no filters.** Spreadsheets filter well, and this keeps the files to 16 names, so an agent can't fill the disk.
- **Fixed file names that are replaced**, for the same reason. The text beside the download warns the user. Dashboard downloads go to the browser's download folder instead.
- **The Excel writer is our own small one**, because one plain sheet needs little and it avoids a new dependency. Tests check its structure; opening a file in Excel or LibreOffice remains a manual check.
- **Bank text is cleaned as it is for the agent**, since exports are likely to be shared. Text over 120 characters is cut, and long numbers are masked.
- **Ids are left out**, as they mean nothing to the user. An exported file is therefore not a backup that can be restored.
- **The agent may export without approval**: it changes no financial data, and the architecture lists it as a tool. The agent can't read the file in the chat, and its reply holds only the file name and row count.
- **The agent isn't given the full folder path**, because it usually contains the user's name. The dashboard shows it.
- **CSV gets the `'` prefix and Excel doesn't**, since typed text cells are never run as formulas. Saving that Excel file as CSV from a spreadsheet program is outside the app's control.
