# implement ui-1

target: packages/web/src/ImportSection.tsx
markers: account-fields, csv-controls, preview-table, past-imports

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the imports, types, and existing structure.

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
   54    throw new Error("not implemented");
   55  }
   56  // FACTORY:END account-fields
   57  
   58  // FACTORY:BEGIN csv-controls
   59  /**
   60   * <div className="import-form"> with labelled selects, values being column indexes and option texts
   61   * from columnNames(records, mapping.headerRow):
   62   * - "Date column" (first option value -1, "Choose...");
   63   * - "Description column" (first option value -1, "None");
   64   * - "Amounts are in": value "single" "One column", or "split" "Separate out and in columns".
   65   *   Changing it sets amount to { kind: "single", column: -1, positiveIs: "in" } or { kind:
   66   *   "split", out: -1, in: -1 };
   67   * - single: "Amount column" (first option -1 "Choose...") and "Positive amounts are" with options
   68   *   "in" "money in" and "out" "money out";
   69   * - split: "Money out column" and "Money in column" (first option -1 "Choose...").
   70   * Each change calls onChange with a new mapping; `mapping` is not changed.
   71   */
   72  function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {
   73    throw new Error("not implemented");
   74  }
   75  // FACTORY:END csv-controls
   76  
   77  // FACTORY:BEGIN preview-table
   78  /**
   79   * <div className="table-scroll" tabIndex={0}> with a <table aria-label="Statement pre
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

Now let me read the format.ts file to understand formatCents and other helpers:

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { CATEGORIES } from "@finapp/shared/categories";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { Account, Category } from "@finapp/shared/schemas";
    5  
    6  /**
    7   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    8   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    9   */
   10  export function formatDay(date: string): string {
   11    const [year, month, day] = date.split("-");
   12    const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
   13    return d.toLocaleDateString("en-US", {
   14      timeZone: "UTC",
   15      month: "short",
   16      day: "numeric",
   17      year: "numeric",
   18    });
   19  }
   20  
   21  /**
   22   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   23   */
   24  export function formatMonth(month: string): string {
   25    const [year, mo] = month.split("-");
   26    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   27    return d.toLocaleDateString("en-US", {
   28      timeZone: "UTC",
   29      month: "long",
   30      year: "numeric",
   31    });
   32  }
   33  
   34  /**
   35   * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
   36   * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
   37   * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
   38   */
   39  export function categoryLabel(category: Category | null): string {
   40    if (category === null) return "Unlabeled";
   41    if ((CATEGORIES as readonly string[]).includes(category)) {
   42      return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
   43    }
   44    return category;
   45  }
   46  
   47  /**
   48   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   49   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   50   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   51   */
   52  export function formatBalance(account: Account): string {
   53    if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
   54      return formatCents(-account.balanceCents) + " owed";
   55    }
   56    return formatCents(account.balanceCents);
   57  }
   58  
   59  /**
   60   * An ISO date-time as local date and time, without seconds, in the dashboard's style:
   61   * "Dec 23, 2026, 3:04 PM". Uses new Date(iso).toLocaleString("en-US", { dateStyle: "medium",
   62   * timeStyle: "short" }). `iso` is a valid date-time.
   63   */
   64  export function formatDateTime(iso: string): string {
   65    return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
   66  }
```

## Turn 3 (tool_calls)

### Thinking

Now let me read the test file to understand what's expected:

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

## Turn 4 (tool_calls)

### Thinking

Now I have a good understanding of the codebase. Let me also check if there are any other imports or types I need to be aware of. Let me check the shared money module for formatCents:

### Tool grep

```
{"pattern":"export function formatCents","path":"packages/shared"}
```

→

```
packages/shared/src/money.ts:8: export function formatCents(cents: number): string {
```

## Turn 5 (tool_calls)

### Thinking

Good. Now let me check the formatCents function:

### Tool read_file

```
{"path":"packages/shared/src/money.ts"}
```

→

```
    1  /**
    2   * Formats whole cents as US dollars: 123456 is "$1,234.56", -5 is "-$0.05", 0 and -0 are
    3   * "$0.00". The minus sign comes before the "$". Thousands are separated by commas and there are
    4   * always two digits of cents. Dollars and cents are found with integer arithmetic (% and
    5   * subtraction), never by dividing into a fraction and rounding.
    6   * Throws RangeError("cents must be a whole number") if `cents` is not a safe integer.
    7   */
    8  export function formatCents(cents: number): string {
    9    if (!Number.isSafeInteger(cents)) {
   10      throw new RangeError("cents must be a whole number");
   11    }
   12  
   13    const negative = cents < 0;
   14    const absCents = Math.abs(cents);
   15  
   16    const remainder = absCents % 100;
   17    const dollars = (absCents - remainder) / 100;
   18    const centsStr = remainder.toString().padStart(2, "0");
   19  
   20    const dollarsStr = dollars.toLocaleString("en-US");
   21  
   22    const sign = negative ? "-$" : "$";
   23    return sign + dollarsStr + "." + centsStr;
   24  }
   25  
   26  /** The largest amount a budget or goal can have: $10,000,000.00. */
   27  export const MAX_PLAN_CENTS = 1_000_000_000;
   28  
   29  /**
   30   * Typed dollar text as whole cents, or null. The text is trimmed, then must be, in full: an
   31   * optional "$", the digits of the dollars (either plain digits, or 1 to 3 digits followed by one
   32   * or more groups of "," and exactly 3 digits), and optionally "." with 1 or 2 digits.
   33   * "450" gives 45000, "$1,234.5" gives 123450, "0.01" gives 1. Null for anything else: a sign,
   34   * "1,23", "1.234", ".5", "5.", "1e3", "", "$", a space inside, and a result below 1 or above
   35   * MAX_PLAN_CENTS. Only integer arithmetic: never parse a number that has a "." in it, and never
   36   * multiply a fraction. One decimal digit means tenths ("1.5" is 150). Never throws.
   37   */
   38  export function parseDollars(text: string): number | null {
   39    const trimmed = text.trim();
   40  
   41    if (trimmed.length === 0) return null;
   42  
   43    // Strip optional leading "$"
   44    let s = trimmed;
   45    if (s.startsWith("$")) {
   46      s = s.slice(1);
   47    }
   48  
   49    if (s.length === 0) return null;
   50  
   51    // Count dots — must be 0 or 1
   52    const dotCount = s.split(".").length - 1;
   53    if (dotCount > 1) return null;
   54  
   55    let dollarsStr: string;
   56    let centsStr: string | null = null;
   57  
   58    const dotIndex = s.indexOf(".");
   59    if (dotIndex === -1) {
   60      dollarsStr = s;
   61    } else {
   62      dollarsStr = s.slice(0, dotIndex);
   63      centsStr = s.slice(dotIndex + 1);
   64  
   65      // Cents must be exactly 1 or 2 digits
   66      if (centsStr.length === 0 || centsStr.length > 2) return null;
   67      for (let i = 0; i < centsStr.length; i++) {
   68        if (centsStr.charCodeAt(i) < 0x30 || centsStr.charCodeAt(i) > 0x39) return null;
   69      }
   70    }
   71  
   72    // Dollars part must not be empty
   73    if (dollarsStr.length === 0) return null;
   74  
   75    // Validate dollars: plain ASCII digits, or comma-separated groups
   76    // Plain: [0-9]+
   77    // Comma: [0-9]{1,3}(,[0-9]{3})+
   78    const plainOk = /^[0-9]+$/.test(dollarsStr);
   79    const commaOk = /^[0-9]{1,3}(,[0-9]{3})+$/.test(dollarsStr);
   80    if (!plainOk && !commaOk) return null;
   81  
   82    // Remove commas and parse as integer
   83    const cleanDollars = dollarsStr.replace(/,/g, "");
   84    const dollars = Number(cleanDollars);
   85    if (!Number.isSafeInteger(dollars) || dollars < 0) return null;
   86  
   87    // Build total cents using only integer arithmetic
   88    let totalCents: number;
   89    if (centsStr === null) {
   90      totalCents = dollars * 100;
   91    } else if (centsStr.length === 1) {
   92      totalCents = dollars * 100 + (ce
```

## Turn 6 (length)

### Thinking

Now I have all the context I need. Let me implement the four functions:

1. **AccountFields** - A fragment of labelled controls for account selection and new account creation.
2. **CsvControls** - Controls for CSV column mapping.
3. **PreviewTable** - A table showing preview rows with checkboxes and direction controls.
4. **PastImports** - A list of past imports with remove buttons.

Let me implement them one by one.

### AccountFields

The function takes:
- `imported: Account[]` - list of imported accounts
- `selected: string` - currently selected account id or "new"
- `draft: AccountDraft` - the draft account data
- `onChange: (draft: AccountDraft) => void` - callback when a field changes

The controls:
1. "Account" <select> with options for each imported account (value=id, text="<name> (<institution>)") and "new" option with text "New account"
2. When selected === "new": "Name" and "Bank" text inputs (maxLength 60), and "Type" select with TYPE_LABELS options
3. A text input with inputMode "decimal" labelled "Amount owed now" if type is "credit" or "loan", else "Balance now"

Each control calls onChange with draft and its one field replaced. The account select sets `choice`.

For the amount label, I need to determine the type: if selected === "new", use draft.type, otherwise find the selected account's type.

### CsvControls

The function takes:
- `records: CsvRecord[]` - the CSV records
- `mapping: CsvMapping` - current mapping
- `onChange: (mapping: CsvMapping) => void` - callback when mapping changes

Controls:
1. "Date column" select - first option value -1, text "Choose..."
2. "Description column" select - first option value -1, text "None"
3. "Amounts are in" select - value "single" text "One column", or "split" text "Separate out and in columns"


4. Depending on the amount mode, I need to show either an "Amount column" select with a "Choose..." placeholder and a "Positive amounts are" select for direction, or separate "Money out column" and "Money in column" selects. Each select uses column names from `columnNames(records, mapping.headerRow)`.

### PreviewTable

The function takes:
- `rows: PreviewRow[]` - the preview rows
- `shown: number` - how many rows to display
- `onTick: (index: number, ticked: boolean) => void` - callback for checkbox changes
- `onFlip: (index: number) => void` - callback to reverse direction
- `onMore: () => void` - callback to show more rows

I'll render a scrollable table container with a preview table showing Import, Date, Description, Amount, and Direction columns. For each row, I need to add a checkbox with the appropriate label, format the date, display the description, show the absolute amount in the amount cell, and include a direction select that shows the sign of the amount. When there are more rows than currently shown, I'll add a "Show more" button.

### PastImports

The function takes:
- `imports: ImportSummary[]` - list of past imports
- `accounts: Account[]` - the accounts
- `saving: boolean` - whether a save is in progress
- `onRemove: (importId: string) => void` - callback to remove an import

I'll return null if there are no imports. Otherwise, I'll render a heading, a note about label removal, and a list where each item shows the account name with institution, the date range formatted with formatDay, and the transaction count (singular or plural). Each item will have a remove button with an aria-label that includes the account name and date range, and the button is disabled while saving.

### Reply

Now I have all the context. Let me implement the four functions.

### Tool write_function

```
{"marker":"account-fields","code":"function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {\n  const acctType = selected === \"new\" ? draft.type : imported.find((a) => a.id === selected)?.type ?? \"checking\";\n  const isCreditOrLoan = acctType === \"credit\" || acctType === \"loan\";\n\n  const setChoice = (choice: string) => onChange({ ...draft, choice });\n  const setName = (name: string) => onChange({ ...draft, name });\n  const setBank = (bank: string) => onChange({ ...draft, bank });\n  const setType = (type: Account[\"type\"]) => onChange({ ...draft, type, balance: \"\" });\n  const setBalance = (balance: string) => onChange({ ...draft, balance });\n\n  return (\n    <>\n      <label>\n        Account\n        <select value={selected} onChange={(e) => setChoice(e.target.value)}>\n          {imported.map((a) => (\n            <option key={a.id} value={a.id}>\n              {a.name} ({a.institution})\n            </option>\n          ))}\n          <option value=\"new\">New account</option>\n        </select>\n      </label>\n      {selected === \"new\" && (\n        <>\n          <label>\n            Name\n            <input type=\"text\" maxLength={60} value={draft.name} onChange={(e) => setName(e.target.value)} />\n          </label>\n          <label>\n            Bank\n            <input type=\"text\" maxLength={60} value={draft.bank} onChange={(e) => setBank(e.target.value)} />\n          </label>\n          <label>\n            Type\n            <select value={draft.type} onChange={(e) => setType(e.target.value as Account[\"type\"])}>\n              {Object.entries(TYPE_LABELS).map(([type, label]) => (\n                <option key={type} value={type}>\n                  {label}\n                </option>\n              ))}\n            </select>\n          </label>\n        </>\n      )}\n      <label>\n        {isCreditOrLoan ? \"Amount owed now\" : \"Balance now\"}\n        <input type=\"text\" inputMode=\"decimal\" value={draft.balance} onChange={(e) => setBalance(e.target.value)} />\n      </label>\n    </>\n  );\n}\n"}
```

→

```
OK: wrote 63 lines between the account-fields markers; still to write: csv-controls, preview-table, past-imports
```

### Tool write_function

```
{"marker":"csv-controls","code":"function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {\n  const names = columnNames(records, mapping.headerRow);\n\n  const colOptions = (firstText: string, firstValue: number) => (\n    <>\n      <option value={firstValue}>{firstText}</option>\n      {names.map((name, i) => (\n        <option key={i} value={i}>\n          {name}\n        </option>\n      ))}\n    </>\n  );\n\n  const setAmount = (amount: CsvMapping[\"amount\"]) => onChange({ ...mapping, amount });\n  const setDate = (date: number) => onChange({ ...mapping, date });\n  const setDescription = (description: number) => onChange({ ...mapping, description });\n\n  if (mapping.amount.kind === \"single\") {\n    return (\n      <>\n        <label>\n          Date column\n          <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>\n            {colOptions(\"Choose...\", -1)}\n          </select>\n        </label>\n        <label>\n          Description column\n          <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>\n            {colOptions(\"None\", -1)}\n          </select>\n        </label>\n        <label>\n          Amounts are in\n          <select value={mapping.amount.kind} onChange={(e) => setAmount({ kind: \"single\", column: -1, positiveIs: \"in\" })}>\n            <option value=\"single\">One column</option>\n            <option value=\"split\">Separate out and in columns</option>\n          </select>\n        </label>\n        <label>\n          Amount column\n          <select value={mapping.amount.column} onChange={(e) => setAmount({ ...mapping.amount, column: Number(e.target.value) })}>\n            {colOptions(\"Choose...\", -1)}\n          </select>\n        </label>\n        <label>\n          Positive amounts are\n          <select value={mapping.amount.positiveIs} onChange={(e) => setAmount({ ...mapping.amount, positiveIs: e.target.value as \"in\" | \"out\" })}>\n            <option value=\"in\">money in</option>\n            <option value=\"out\">money out</option>\n          </select>\n        </label>\n      </>\n    );\n  }\n\n  return (\n    <>\n      <label>\n        Date column\n        <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>\n          {colOptions(\"Choose...\", -1)}\n        </select>\n      </label>\n      <label>\n        Description column\n        <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>\n          {colOptions(\"None\", -1)}\n        </select>\n      </label>\n      <label>\n        Amounts are in\n        <select value={mapping.amount.kind} onChange={(e) => setAmount({ kind: \"split\", out: -1, in: -1 })}>\n          <option value=\"single\">One column</option>\n          <option value=\"split\">Separate out and in columns</option>\n        </select>\n      </label>\n      <label>\n        Money out column\n        <select value={mapping.amount.out} onChange={(e) => setAmount({ ...mapping.amount, out: Number(e.target.value) })}>\n          {colOptions(\"Choose...\", -1)}\n        </select>\n      </label>\n      <label>\n        Money in column\n        <select value={mapping.amount.in} onChange={(e) => setAmount({ ...mapping.amount, in: Number(e.target.value) })}>\n          {colOptions(\"Choose...\", -1)}\n        </select>\n      </label>\n    </>\n  );\n}\n"}
```

→

```
OK: wrote 106 lines between the csv-controls markers; still to write: preview-table, past-imports
```

### Tool write_function

```
{"marker":"preview-table","code":"function PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {\n  return (\n    <div className=\"table-scroll\" tabIndex={0}>\n      <table aria-label=\"Statement preview\">\n        <thead>\n          <tr>\n            <th>Import</th>\n            <th>Date</th>\n            <th>Description</th>\n            <th>Amount</th>\n            <th>Direction</th>\n          </tr>\n        </thead>\n        <tbody>\n          {rows.slice(0, shown).map((row, i) => {\n            const n = i + 1;\n            const direction = row.amountCents >= 0 ? \"in\" : \"out\";\n            return (\n              <tr key={i}>\n                <td>\n                  <input\n                    type=\"checkbox\"\n                    aria-label={`Import row ${n}`}\n                    checked={row.ticked}\n                    onChange={(e) => onTick(i, e.target.checked)}\n                  />\n                </td>\n                <td>{formatDay(row.date)}</td>\n                <td>\n                  {row.description}\n                  {row.duplicate && <span className=\"import-duplicate\">Already imported?</span>}\n                </td>\n                <td className=\"amount\">{formatCents(Math.abs(row.amountCents))}</td>\n                <td>\n                  <select\n                    aria-label={`Direction of row ${n}`}\n                    value={direction}\n                    onChange={(e) => {\n                      if (e.target.value !== direction) {\n                        onFlip(i);\n                      }\n                    }}\n                  >\n                    <option value=\"in\">money in</option>\n                    <option value=\"out\">money out</option>\n                  </select>\n                </td>\n              </tr>\n            );\n          })}\n        </tbody>\n      </table>\n      {rows.length > shown && <button type=\"button\" onClick={onMore}>Show more</button>}\n    </div>\n  );\n}\n"}
```

→

```
OK: wrote 70 lines between the preview-table markers; still to write: past-imports
```

### Tool write_function

```
{"marker":"past-imports"
```

→

```
ERROR: bad arguments (Expecting ',' delimiter: line 1 column 25 (char 24))
```

## ERROR

llama server HTTP 500: {"error":{"code":500,"message":"Failed to parse tool call arguments as JSON: [json.exception.parse_error.101] parse error at line 1, column 25: syntax error while parsing object - unexpected end of in; wrote 3/4; missing: past-imports
