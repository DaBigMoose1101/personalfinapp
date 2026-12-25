# implement ui-2

target: packages/web/src/ImportSection.tsx
markers: import-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and the necessary context files to understand the full implementation requirements.

### Tool read_file

```
{"path":"packages/web/src/ImportSection.tsx"}
```

→

```
    1  // Importing a CSV or PDF statement: choose a file, check what was read, import it.
    2  import type { Overview } from "@finapp/shared/overview";
    3  import type { Account } from "@finapp/shared/schemas";
    4  import {
    5    csvRows,
    6    guessCsvMapping,
    7    guessStatementEnd,
    8    isImportedAccount,
    9    listImports,
   10    MAX_IMPORT_ROWS,
   11    statementRows,
   12    type CsvMapping,
   13    type CsvRecord,
   14    type ImportSummary,
   15    type ReadResult,
   16  } from "@finapp/shared/statement";
   17  import { useEffect, useId, useState, type ReactElement } from "react";
   18  import type { Change } from "./changes.ts";
   19  import { formatDay } from "./format.ts";
   20  import { formatCents } from "@finapp/shared/money";
   21  import {
   22    accountChoice,
   23    columnNames,
   24    mappingComplete,
   25    previewRows,
   26    saveRequest,
   27    skippedText,
   28    summaryText,
   29    useImportFile,
   30    type AccountDraft,
   31    type PreviewRow,
   32    type RowEdits,
   33  } from "./import-form.ts";
   34  
   35  /** How many preview rows each "Show more" adds. */
   36  const PAGE = 100;
   37  /** The column choice before the user has made one, when none could be guessed. */
   38  const BLANK_MAPPING: CsvMapping = { headerRow: -1, date: -1, description: -1, amount: { kind: "single", column: -1, positiveIs: "in" } };
   39  const TYPE_LABELS: Record<Account["type"], string> = { checking: "Checking", savings: "Savings", credit: "Credit card", loan: "Loan" };
   40  
   41  // FACTORY:BEGIN account-fields
   42  /**
   43   * A fragment of labelled controls (label text wraps the control, so it is the accessible name):
   44   * - "Account" <select value={selected}>: one option per imported account, value its id, text
   45   *   "<name> (<institution>)", then value "new", text "New account";
   46   * - only when selected is "new": "Name" and "Bank" text inputs (maxLength 60) and a "Type" select
   47   *   with the TYPE_LABELS options;
   48   * - a text input (inputMode "decimal") labelled "Amount owed now" if the type (of the selected
   49   *   account, or draft.type when new) is "credit" or "loan", else "Balance now".
   50   * Each control calls onChange with draft and its one field replaced (the account select sets
   51   * `choice`).
   52   */
   53  function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {
   54    const acctType = selected === "new" ? draft.type : imported.find((a) => a.id === selected)?.type ?? "checking";
   55    const isCreditOrLoan = acctType === "credit" || acctType === "loan";
   56  
   57    const setChoice = (choice: string) => onChange({ ...draft, choice });
   58    const setName = (name: string) => onChange({ ...draft, name });
   59    const setBank = (bank: string) => onChange({ ...draft, bank });
   60    const setType = (type: Account["type"]) => onChange({ ...draft, type, balance: "" });
   61    const setBalance = (balance: string) => onChange({ ...draft, balance });
   62  
   63    return (
   64      <>
   65        <label>
   66          Account
   67          <select value={selected} onChange={(e) => setChoice(e.target.value)}>
   68            {imported.map((a) => (
   69              <option key={a.id} value={a.id}>
   70                {a.name} ({a.institution})
   71              </option>
   72            ))}
   73            <option value="new">New account</option>
   74          </select>
   75        </label>
   76        {selected === "new" && (
   77          <>
   78            <label>
   79              Name
   80              <input type="text" maxLength={60} value={draft.name} onChange={(e) => setName(e.target.value)} />
   81            </label>
   82            <label>
   83              Bank
   84              <input type="text" maxLength={60} val
```

### Tool read_file

```
{"path":"packages/web/src/import-form.ts"}
```

→

```
    1  // The logic behind the Import section: reading the chosen file, the preview and the request.
    2  import { cleanBankText } from "@finapp/shared/bank-text";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { Account, Transaction } from "@finapp/shared/schemas";
    5  import { duplicateRows, parseCsv, parseStatementAmount, type CsvMapping, type CsvRecord, type ImportRow } from "@finapp/shared/statement";
    6  import { useRef, useState } from "react";
    7  import { loadPdfLines } from "./load.ts";
    8  
    9  const MAX_CSV_BYTES = 10 * 1024 * 1024;
   10  /** How many skipped line numbers are written out. */
   11  const SHOWN_SKIPPED = 10;
   12  
   13  export type ChosenFile = { importId: string } & ({ kind: "csv"; records: CsvRecord[] } | { kind: "pdf"; lines: string[] });
   14  /** What the account fields hold. choice is an account id, "new", or "" for the default. */
   15  export type AccountDraft = { choice: string; name: string; bank: string; type: Account["type"]; balance: string };
   16  /** The user's changes to preview rows, by row index. */
   17  export type RowEdits = ReadonlyMap<number, { ticked?: boolean; flipped?: boolean }>;
   18  export type PreviewRow = ImportRow & { ticked: boolean; duplicate: boolean };
   19  export type SaveRequest = {
   20    importId: string;
   21    account:
   22      | { kind: "existing"; id: string; balanceCents: number | null }
   23      | { kind: "new"; name: string; institution: string; type: Account["type"]; balanceCents: number };
   24    rows: ImportRow[];
   25  };
   26  export type ImportFile = {
   27    file: ChosenFile | null;
   28    loading: boolean;
   29    error: string;
   30    choose: (file: File | null) => void;
   31    clear: () => void;
   32  };
   33  
   34  // FACTORY:BEGIN account-choice
   35  /**
   36   * The selected account: `choice` if it is "new" or the id of one of `imported`; else the first of
   37   * `imported`'s ids, or "new" when there are none.
   38   */
   39  export function accountChoice(choice: string, imported: Account[]): string {
   40    if (choice === "new") return "new";
   41    if (imported.some((a) => a.id === choice)) return choice;
   42    if (imported.length > 0) return imported[0].id;
   43    return "new";
   44  }
   45  // FACTORY:END account-choice
   46  
   47  // FACTORY:BEGIN is-pdf-file
   48  /**
   49   * True if the file's first five bytes are "%PDF-" (read with file.slice(0, 5).text()).
   50   */
   51  export async function isPdfFile(file: Blob): Promise<boolean> {
   52    const slice = file.slice(0, 5);
   53    const text = await slice.text();
   54    return text === "%PDF-";
   55  }
   56  // FACTORY:END is-pdf-file
   57  
   58  // FACTORY:BEGIN use-import-file
   59  /**
   60   * A React hook holding the chosen statement. file starts null, loading false, error "".
   61   * choose(f): first clears file and error; with null, nothing more. Else loading is true while:
   62   * - isPdfFile(f): await loadPdfLines(token, f). "loaded": file = { importId, kind: "pdf", lines };
   63   *   "locked": onLocked(); "error": error = the message.
   64   * - else (CSV): over MAX_CSV_BYTES: error "That file is over 10 MB." (and no reading). Else file =
   65   *   { importId, kind: "csv", records: parseCsv(await f.text()) }.
   66   * A failure to read the file: error "Couldn't read that file.". importId is crypto.randomUUID(),
   67   * made once per choose. A result that arrives after a later choose or clear is ignored (count
   68   * calls in a useRef). No request is made for a CSV.
   69   * clear(): back to the start, and ignores anything still loading.
   70   */
   71  export function useImportFile(token: string, onLocked: () => void): ImportFile {
   72    const [file, setFile] = useState<ChosenFile | null>(null);
   73    const [loading, setLoading] = useState<boolean>(false);
   74    const [error, setError] = useState<string>("");
   75    cons
```

### Tool read_file

```
{"path":"packages/shared/src/statement.ts"}
```

→

```
    1  // Reading a bank statement (CSV records, or the text lines of a PDF) into rows to import. Pure: no
    2  // zod, no Node imports, inputs never changed. Money is integer cents and never -0; dates are
    3  // YYYY-MM-DD. Amounts in rows use the app's signs: money out negative, money in positive.
    4  import type { Account, Transaction } from "./schemas.ts";
    5  
    6  export const MAX_IMPORT_ROWS = 5000;
    7  export type ImportRow = { date: string; description: string; amountCents: number };
    8  /** skippedLines are 1-based and ascending. */
    9  export type ReadResult = { rows: ImportRow[]; skippedLines: number[] };
   10  /** cents keeps the written sign; explicit is set by a final CR ("in") or DR ("out"). */
   11  export type ParsedAmount = { cents: number; explicit: "in" | "out" | null };
   12  export type CsvRecord = { line: number; cells: string[] };
   13  export type CsvAmount =
   14    | { kind: "single"; column: number; positiveIs: "in" | "out" }
   15    | { kind: "split"; out: number; in: number };
   16  /** headerRow is an index into the records (-1 = no header); the others are column indexes. */
   17  export type CsvMapping = { headerRow: number; date: number; description: number; amount: CsvAmount };
   18  /** The columns found by findHeader or guessColumns. description is -1 when there is none. */
   19  export type CsvColumns = {
   20    headerRow: number;
   21    date: number;
   22    description: number;
   23    amount: { kind: "single"; column: number } | { kind: "split"; out: number; in: number };
   24  };
   25  export type Direction = "in" | "out";
   26  export type LeadingDate = { month: number; day: number; year: number | null; rest: string };
   27  export type FullDate = { date: string; start: number; end: number };
   28  export type ImportSummary = { importId: string; accountId: string; count: number; from: string; to: string };
   29  
   30  /** Largest amount a statement may hold, in cents. */
   31  const MAX_AMOUNT_CENTS = 1_000_000_000;
   32  const MAX_DESCRIPTION = 200;
   33  /** Header names, compared trimmed and in lower case, in order of preference. */
   34  const DATE_NAMES = ["transaction date", "trans. date", "date", "posting date", "posted date", "post date"];
   35  const DESCRIPTION_NAMES = ["description", "payee", "merchant", "name", "memo", "details"];
   36  const AMOUNT_NAMES = ["amount", "transaction amount"];
   37  const OUT_NAMES = ["debit", "withdrawal", "withdrawals", "money out"];
   38  const IN_NAMES = ["credit", "deposit", "deposits", "money in"];
   39  const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
   40  const IN_HEADINGS = ["deposits", "credits", "additions", "payments received", "refunds"];
   41  const OUT_HEADINGS = ["withdrawals", "debits", "checks", "purchases", "fees", "interest charged"];
   42  
   43  // FACTORY:BEGIN parse-statement-amount
   44  /**
   45   * Reads one amount written by a bank, or null if the text is anything else. No float arithmetic
   46   * (build cents from the digit strings: whole * 100 + fraction padded to two digits). The text is
   47   * trimmed. Then, all of it must be:
   48   * - optionally, at the end, "CR" (explicit "in") or "DR" (explicit "out"), any letter case,
   49   *   with or without spaces before it; otherwise explicit is null;
   50   * - at most one sign: a leading "+", "-" or "\u2212" (minus sign); or a trailing "-" or "\u2212"; or
   51   *   parentheses around the number. All but "+" make cents negative;
   52   * - at most one "$", before or after a leading sign or "(" ("$-5", "-$5", "($5)", "$(5)");
   53   * - the number: digits, either plain or with comma groups of exactly three ("1,234,567"), then
   54   *   optionally "." and 1 or 2 digits. ".5", "1,23", "1.234" and inner spaces are null.
   55   * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is a
```

## Turn 2 (tool_calls)

### Thinking

I need to read more of the statement.ts file to understand the helper functions, and then read the test file to understand what's expected.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":400}
```

→

```
  400      // Find amount name column
  401      let amountNameCol = -1;
  402      for (const name of AMOUNT_NAMES) {
  403        const idx = lowerCells.indexOf(name);
  404        if (idx !== -1) { amountNameCol = idx; break; }
  405      }
  406  
  407      // Find out column
  408      let outCol = -1;
  409      for (const name of OUT_NAMES) {
  410        const idx = lowerCells.indexOf(name);
  411        if (idx !== -1) { outCol = idx; break; }
  412      }
  413  
  414      // Find in column
  415      let inCol = -1;
  416      for (const name of IN_NAMES) {
  417        const idx = lowerCells.indexOf(name);
  418        if (idx !== -1) { inCol = idx; break; }
  419      }
  420  
  421      // Must have date AND (amount name OR both out and in)
  422      const hasAmountName = amountNameCol !== -1;
  423      const hasOut = outCol !== -1;
  424      const hasIn = inCol !== -1;
  425      if (!hasAmountName && !(hasOut && hasIn)) continue;
  426  
  427      // Find description column
  428      let descCol = -1;
  429      for (const name of DESCRIPTION_NAMES) {
  430        const idx = lowerCells.indexOf(name);
  431        if (idx !== -1) { descCol = idx; break; }
  432      }
  433  
  434      // Determine amount type
  435      let amount: CsvColumns["amount"];
  436      if (hasOut && hasIn) {
  437        amount = { kind: "split", out: outCol, in: inCol };
  438      } else {
  439        amount = { kind: "single", column: amountNameCol! };
  440      }
  441  
  442      return { headerRow: i, date: dateCol, description: descCol, amount };
  443    }
  444    return null;
  445  }
  446  // FACTORY:END find-header
  447  
  448  // FACTORY:BEGIN longest-text-column
  449  /**
  450   * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
  451   * `records`; the lowest index on a tie. -1 if no unused column has any text.
  452   */
  453  function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  454    // Determine the number of columns from the first record
  455    if (records.length === 0) return -1;
  456    const numCols = records[0].cells.length;
  457  
  458    let bestCol = -1;
  459    let bestTotal = -1;
  460  
  461    for (let col = 0; col < numCols; col++) {
  462      if (used.has(col)) continue;
  463  
  464      let total = 0;
  465      for (const record of records) {
  466        const cell = record.cells[col];
  467        if (cell !== undefined) {
  468          total += cell.trim().length;
  469        }
  470      }
  471  
  472      if (total > bestTotal) {
  473        bestTotal = total;
  474        bestCol = col;
  475      }
  476    }
  477  
  478    // -1 if no unused column has any text
  479    return bestTotal > 0 ? bestCol : -1;
  480  }
  481  // FACTORY:END longest-text-column
  482  
  483  // FACTORY:BEGIN guess-columns
  484  /**
  485   * Columns of a file without a header, from the first record only: date is the first column where
  486   * parseStatementDate is not null; amount is {kind: "single"} at the first other column where
  487   * parseStatementAmount is not null; description is longestTextColumn([first record], {date,
  488   * amount}) (may be -1). headerRow is -1. null without records, a date or an amount.
  489   */
  490  function guessColumns(records: CsvRecord[]): CsvColumns | null {
  491    if (records.length === 0) return null;
  492  
  493    const first = records[0];
  494    const cells = first.cells;
  495  
  496    // Find date column: first column where parseStatementDate is not null
  497    let dateCol = -1;
  498    for (let col = 0; col < cells.length; col++) {
  499      if (parseStatementDate(cells[col]) !== null) {
  500        dateCol = col;
  501        break;
  502      }
  503    }
  504    if (dateCol === -1) return null;
  505  
  506    // Find amount column: first OTHER column where parseStatementAmount is not null
  507    let amountCol = -1;
  508  
```

### Tool read_file

```
{"path":"packages/web/src/import.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // Spec 017, AC10: the Import section.
    3  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    4  import type { Account } from "@finapp/shared/schemas";
    5  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    6  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    7  import { App } from "./App.tsx";
    8  import { withIdleChat } from "./chat-stub.ts";
    9  import {
   10    accountChoice, balanceCents, columnNames, isPdfFile, mappingComplete, previewRows, saveRequest, skippedText, summaryText,
   11    type AccountDraft,
   12  } from "./import-form.ts";
   13  import { loadPdfLines, NOT_RUNNING } from "./load.ts";
   14  
   15  const TOKEN = "ab".repeat(32);
   16  const OLD = "22222222-2222-4222-8222-222222222222";
   17  const imported: Account = { id: "import-account-x", name: "Card", institution: "Credit Union", type: "credit", balanceCents: -100, creditLimitCents: null };
   18  const sample: Account = { id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null };
   19  const tx = (id: string, accountId: string, date: string, amountCents: number): OverviewTransaction => ({
   20    id, accountId, date, amountCents, description: "OLD", merchant: "Old", pending: false, pendingTransactionId: null, category: null,
   21  });
   22  
   23  const EMPTY: Overview = {
   24    dataSet: "sample", exportsDir: "/data/sample/exports", revision: 1, charts: [], accounts: [], transactions: [], categories: [],
   25    cashFlow: [], spending: [], rules: [], ruleProposals: [], budgets: [], goals: [], budgetProposals: [], goalProposals: [],
   26    forecast: { asOf: null, recurring: [], unavailable: "no-cash-account", forecast: null }, spendingLimit: { asOf: null, limit: null },
   27    metrics: [], metricProposals: [], costCuts: { asOf: null, months: [], cuts: [], totalCents: 0, unlabeledCents: 0, assumptions: [] },
   28    debtPayoff: { asOf: null, extraCents: 0, monthlyCents: 0, debts: [], highestRate: null, smallestBalance: null, assumptions: [] },
   29  };
   30  const WITH_IMPORT: Overview = {
   31    ...EMPTY, accounts: [sample, imported], transactions: [tx(`import-${OLD}-0`, imported.id, "2026-01-05", -500)],
   32  };
   33  
   34  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   35  const json = (value: unknown) => new Response(JSON.stringify(value));
   36  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   37  const sent = () => JSON.parse(posts().at(-1)![1].body as string);
   38  
   39  beforeEach(() => {
   40    vi.useFakeTimers({ toFake: ["Date"] });
   41    vi.setSystemTime(new Date(2026, 2, 15, 12));
   42    fetchMock.mockReset();
   43    vi.stubGlobal("fetch", withIdleChat(fetchMock));
   44  });
   45  afterEach(() => {
   46    cleanup();
   47    vi.unstubAllGlobals();
   48    vi.useRealTimers();
   49  });
   50  
   51  const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0)); });
   52  type Reply = (url: string, init: RequestInit) => Promise<Response>;
   53  async function open(overview: Overview = EMPTY, reply: Reply = async () => json(overview)) {
   54    fetchMock.mockImplementation(async (url, init) => (init.method === "POST" ? reply(url, init) : json(overview)));
   55    const view = render(<App token={TOKEN} />);
   56    await screen.findByRole("heading", { level: 2, name: "Import" });
   57    return view;
   58  }
   59  const section = () => screen.getByRole("region", { name: "Import" });
   60  const q = () => within(section());
   61  const select = (name: string) => q().getByRole("combobox", { name }) as HTMLSelectElement;
   62  const box = (label: string) => q().getByLabelText(label) as HTMLInputElement;
   63  const type = (label: string, value: string) 
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (35149 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":35149,"n_ctx":32768}}
