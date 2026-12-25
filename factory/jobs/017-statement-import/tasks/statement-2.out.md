# implement statement-2

target: packages/shared/src/statement.ts
markers: clean-description, find-header, longest-text-column, guess-columns, guess-csv-mapping, csv-rows

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the types, constants, and helper functions available.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","end_line":50,"start_line":1}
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
[lines 1-50 of 404]
```

## Turn 2 (tool_calls)

### Thinking

Let me continue reading the file to see the helper functions like parseCsv, parseStatementDate, and parseStatementAmount.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":50,"end_line":150}
```

→

```
   50   * - at most one sign: a leading "+", "-" or "\u2212" (minus sign); or a trailing "-" or "\u2212"; or
   51   *   parentheses around the number. All but "+" make cents negative;
   52   * - at most one "$", before or after a leading sign or "(" ("$-5", "-$5", "($5)", "$(5)");
   53   * - the number: digits, either plain or with comma groups of exactly three ("1,234,567"), then
   54   *   optionally "." and 1 or 2 digits. ".5", "1,23", "1.234" and inner spaces are null.
   55   * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is allowed). Zero is
   56   * cents 0, never -0. An empty text is null. Never throws.
   57   */
   58  export function parseStatementAmount(text: string): ParsedAmount | null {
   59    const s = text.trim();
   60    if (s.length === 0) return null;
   61  
   62    // Extract optional trailing CR/DR (case insensitive, with optional spaces before)
   63    let explicit: "in" | "out" | null = null;
   64    const upper = s.toUpperCase();
   65    if (upper.endsWith("CR") || upper.endsWith("DR")) {
   66      explicit = upper.endsWith("CR") ? "in" : "out";
   67      const before = s.slice(0, -2);
   68      const trimmedBefore = before.trimEnd();
   69      if (trimmedBefore.length === 0) return null;
   70      const betweenPart = before.slice(trimmedBefore.length);
   71      if (!/^\s*$/.test(betweenPart)) return null;
   72    }
   73  
   74    let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;
   75  
   76    // Count $ signs - must be 0 or 1
   77    const dollarCount = (amountPart.match(/\$/g) || []).length;
   78    if (dollarCount > 1) return null;
   79    amountPart = amountPart.replace(/\$/, "");
   80  
   81    // Check for signs - at most one sign type allowed
   82    let negative = false;
   83    let signUsed = false;
   84  
   85    // Leading sign: +, -, − (U+2212)
   86    if (amountPart.length > 0 && (amountPart[0] === "+" || amountPart[0] === "-" || amountPart.charCodeAt(0) === 0x2212)) {
   87      if (amountPart[0] !== "+") {
   88        negative = true;
   89      }
   90      signUsed = true;
   91      amountPart = amountPart.slice(1);
   92      if (amountPart.length === 0) return null;
   93    }
   94  
   95    // Parentheses around the number
   96    if (amountPart[0] === "(") {
   97      if (signUsed) return null;
   98      if (amountPart[amountPart.length - 1] !== ")") return null;
   99      negative = true;
  100      signUsed = true;
  101      amountPart = amountPart.slice(1, -1);
  102      if (amountPart.length === 0) return null;
  103    }
  104  
  105    // Trailing sign: -, − (U+2212) - not +
  106    if (amountPart.length > 0 && (amountPart[amountPart.length - 1] === "-" || amountPart.charCodeAt(amountPart.length - 1) === 0x2212)) {
  107      if (signUsed) return null;
  108      negative = true;
  109      signUsed = true;
  110      amountPart = amountPart.slice(0, -1);
  111      if (amountPart.length === 0) return null;
  112    }
  113  
  114    // Parse the number: digits with comma groups of exactly 3, optionally "." and 1-2 digits
  115    const numMatch = amountPart.match(/^(\d{1,3}(?:,\d{3})*)(?:\.(\d{1,2}))?$/);
  116    if (!numMatch) return null;
  117  
  118    const wholeStr = numMatch[1].replace(/,/g, "");
  119    const fracStr = numMatch[2] || "";
  120    const whole = Number(wholeStr);
  121    const frac = Number(fracStr.padEnd(2, "0"));
  122    const cents = whole * 100 + frac;
  123  
  124    // Check MAX_AMOUNT_CENTS
  125    if (cents > MAX_AMOUNT_CENTS) return null;
  126  
  127    // Apply sign, zero is never -0
  128    const resultCents = negative ? (cents === 0 ? 0 : -cents) : cents;
  129  
  130    return { cents: resultCents, explicit };
  131  }
  132  // FACTORY:END parse-statement-amount
  133  
  134  // FACTORY:BEGIN iso-date
  135  /**
  136   * "YYYY-MM-DD" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years
  137   * included; e
```

## Turn 3 (tool_calls)

### Thinking

Let me continue reading to find parseStatementDate and parseCsv.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":150,"end_line":250}
```

→

```
  150    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  151  }
  152  // FACTORY:END iso-date
  153  
  154  // FACTORY:BEGIN parse-statement-date
  155  /**
  156   * The trimmed text as YYYY-MM-DD, or null. Accepted, and nothing else:
  157   * - YYYY-MM-DD, alone or followed by a space or "T" and a time (the time starts with 1 or 2
  158   *   digits and ":"; whatever follows it is ignored);
  159   * - M/D/YYYY, M/D/YY (20YY), and both with "-" instead of "/" (the two separators must match).
  160   *   M and D are 1 or 2 digits.
  161   * It must be a real calendar date (use isoDate).
  162   */
  163  export function parseStatementDate(text: string): string | null {
  164    const s = text.trim();
  165    if (s.length === 0) return null;
  166  
  167    // Try YYYY-MM-DD format (with optional time suffix)
  168    const ymdMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|T|$)/);
  169    if (ymdMatch) {
  170      const year = Number(ymdMatch[1]);
  171      const month = Number(ymdMatch[2]);
  172      const day = Number(ymdMatch[3]);
  173      return isoDate(year, month, day);
  174    }
  175  
  176    // Try M/D/YYYY, M/D/YY, M-D-YYYY, M-D-YY (separators must match)
  177    const sepMatch = s.match(/^(\d{1,2})([/-])(\d{1,2})\2(\d{2,4})$/);
  178    if (sepMatch) {
  179      const month = Number(sepMatch[1]);
  180      const day = Number(sepMatch[3]);
  181      let year = Number(sepMatch[4]);
  182      if (year < 100) year += 2000; // 2-digit year: 20YY
  183      return isoDate(year, month, day);
  184    }
  185  
  186    return null;
  187  }
  188  // FACTORY:END parse-statement-date
  189  
  190  // FACTORY:BEGIN delimiter-of
  191  /**
  192   * The delimiter of a CSV text: whichever of ",", ";" and tab occurs most often outside double
  193   * quotes in the first non-blank line; "," on a tie, or when none occurs. A line ends at CR or LF
  194   * outside quotes. Blank means only whitespace.
  195   */
  196  function delimiterOf(text: string): "," | ";" | "\t" {
  197    throw new Error("not implemented");
  198  }
  199  // FACTORY:END delimiter-of
  200  
  201  // FACTORY:BEGIN parse-csv
  202  /**
  203   * The records of a CSV text, each with the 1-based line it starts on. A leading BOM (U+FEFF) is
  204   * dropped. The delimiter is delimiterOf(text). A cell that starts with a double quote is quoted:
  205   * it may hold delimiters and line breaks, and "" means one quote; characters after the closing
  206   * quote up to the delimiter are kept as they are. A quote elsewhere in a cell is an ordinary
  207   * character. CRLF, LF and CR each end a record and each count as one line, also inside quotes
  208   * (where the cell keeps the characters as written). Blank lines (whose text is only whitespace)
  209   * are dropped but still counted. An unclosed quote runs to the end of the text. Cells are not
  210   * trimmed. A final line break adds no record. Never throws.
  211   */
  212  export function parseCsv(text: string): CsvRecord[] {
  213    throw new Error("not implemented");
  214  }
  215  // FACTORY:END parse-csv
  216  
  217  // FACTORY:BEGIN clean-description
  218  /**
  219   * A description from bank text: each control character (/\p{Cc}/gu) replaced by a space, runs of
  220   * whitespace collapsed to one space, trimmed, then cut to the first MAX_DESCRIPTION code points
  221   * (Array.from, so a surrogate pair is never split).
  222   */
  223  function cleanDescription(text: string): string {
  224    throw new Error("not implemented");
  225  }
  226  // FACTORY:END clean-description
  227  
  228  // FACTORY:BEGIN find-header
  229  /**
  230   * The header among the first 20 records: the first one whose cells (trimmed, lower case) hold a
  231   * name of DATE_NAMES and either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of
  232   * IN_NAMES. null if none. In it, each column is the cell matching 
```

## Turn 4 (tool_calls)

### Thinking

Let me continue reading to see the rest of the file, including the guessColumns, guessCsvMapping, and csvRows functions.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":250,"end_line":350}
```

→

```
  250  
  251    // Return the delimiter with the highest count, comma on tie
  252    if (semiCount > commaCount && semiCount > tabCount) return ";";
  253    if (tabCount > commaCount && tabCount > semiCount) return "\t";
  254    return ",";
  255  }
  256  // FACTORY:END delimiter-of
  257  
  258  // FACTORY:BEGIN parse-csv
  259  /**
  260   * The records of a CSV text, each with the 1-based line it starts on. A leading BOM (U+FEFF) is
  261   * dropped. The delimiter is delimiterOf(text). A cell that starts with a double quote is quoted:
  262   * it may hold delimiters and line breaks, and "" means one quote; characters after the closing
  263   * quote up to the delimiter are kept as they are. A quote elsewhere in a cell is an ordinary
  264   * character. CRLF, LF and CR each end a record and each count as one line, also inside quotes
  265   * (where the cell keeps the characters as written). Blank lines (whose text is only whitespace)
  266   * are dropped but still counted. An unclosed quote runs to the end of the text. Cells are not
  267   * trimmed. A final line break adds no record. Never throws.
  268   */
  269  export function parseCsv(text: string): CsvRecord[] {
  270    throw new Error("not implemented");
  271  }
  272  // FACTORY:END parse-csv
  273  
  274  // FACTORY:BEGIN clean-description
  275  /**
  276   * A description from bank text: each control character (/\p{Cc}/gu) replaced by a space, runs of
  277   * whitespace collapsed to one space, trimmed, then cut to the first MAX_DESCRIPTION code points
  278   * (Array.from, so a surrogate pair is never split).
  279   */
  280  function cleanDescription(text: string): string {
  281    throw new Error("not implemented");
  282  }
  283  // FACTORY:END clean-description
  284  
  285  // FACTORY:BEGIN find-header
  286  /**
  287   * The header among the first 20 records: the first one whose cells (trimmed, lower case) hold a
  288   * name of DATE_NAMES and either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of
  289   * IN_NAMES. null if none. In it, each column is the cell matching the earliest name of its list
  290   * (list order is the preference, not column order). If both out and in are there the amount is
  291   * "split", even when an amount name is there too. headerRow is the record's index; description is
  292   * the column of DESCRIPTION_NAMES, or -1.
  293   */
  294  function findHeader(records: CsvRecord[]): CsvColumns | null {
  295    throw new Error("not implemented");
  296  }
  297  // FACTORY:END find-header
  298  
  299  // FACTORY:BEGIN longest-text-column
  300  /**
  301   * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
  302   * `records`; the lowest index on a tie. -1 if no unused column has any text.
  303   */
  304  function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  305    throw new Error("not implemented");
  306  }
  307  // FACTORY:END longest-text-column
  308  
  309  // FACTORY:BEGIN guess-columns
  310  /**
  311   * Columns of a file without a header, from the first record only: date is the first column where
  312   * parseStatementDate is not null; amount is {kind: "single"} at the first other column where
  313   * parseStatementAmount is not null; description is longestTextColumn([first record], {date,
  314   * amount}) (may be -1). headerRow is -1. null without records, a date or an amount.
  315   */
  316  function guessColumns(records: CsvRecord[]): CsvColumns | null {
  317    throw new Error("not implemented");
  318  }
  319  // FACTORY:END guess-columns
  320  
  321  // FACTORY:BEGIN guess-csv-mapping
  322  /**
  323   * The guessed column choice, or null. columns = findHeader(records) ?? guessColumns(records). A
  324   * description of -1 is replaced by longestTextColumn(records after headerRow, the date and amount
  325   * (or out and in) columns). For a single amount column, positiveIs is 
```

## Turn 5 (tool_calls)

### Thinking

Now let me read the test file to understand what the tests expect.

### Tool read_file

```
{"path":"packages/shared/src/statement.test.ts"}
```

→

```
    1  // Spec 017, AC2 to AC5: reading statements.
    2  import { describe, expect, it } from "vitest";
    3  import type { Transaction } from "./schemas.ts";
    4  import {
    5    csvRows,
    6    duplicateRows,
    7    guessCsvMapping,
    8    guessStatementEnd,
    9    isImportedAccount,
   10    listImports,
   11    parseCsv,
   12    parseStatementAmount,
   13    parseStatementDate,
   14    statementRows,
   15    type CsvMapping,
   16    type ImportRow,
   17  } from "./statement.ts";
   18  
   19  const row = (date: string, description: string, amountCents: number): ImportRow => ({ date, description, amountCents });
   20  const tx = (id: string, date: string, amountCents: number, accountId = "import-account-a"): Transaction => ({
   21    id, accountId, date, amountCents, description: "x", merchant: "x", pending: false, pendingTransactionId: null,
   22  });
   23  
   24  describe("parseStatementAmount", () => {
   25    it.each([
   26      ["0", 0, null], ["5", 500, null], ["5.1", 510, null], ["5.12", 512, null], ["  12.34  ", 1234, null],
   27      ["1234.56", 123456, null], ["1,234.56", 123456, null], ["1,234,567", 123456700, null], ["0.07", 7, null],
   28      ["$5.00", 500, null], ["-5.00", -500, null], ["\u22125.00", -500, null], ["5.00-", -500, null], ["5.00\u2212", -500, null],
   29      ["(5.00)", -500, null], ["+5.00", 500, null], ["-$5.00", -500, null], ["$-5.00", -500, null], ["($5.00)", -500, null],
   30      ["$(5.00)", -500, null], ["+$5", 500, null], ["5.00 CR", 500, "in"], ["5.00CR", 500, "in"], ["5.00 cr", 500, "in"],
   31      ["5.00 DR", 500, "out"], ["$1,000.00DR", 100000, "out"], ["-5.00 CR", -500, "in"],
   32      ["10000000.00", 1_000_000_000, null], ["-10,000,000.00", -1_000_000_000, null], ["19.99", 1999, null],
   33    ])("reads %s", (text, cents, explicit) => {
   34      expect(parseStatementAmount(text as string)).toEqual({ cents, explicit });
   35    });
   36  
   37    it("never gives -0", () => {
   38      for (const text of ["-0", "(0.00)", "0.00-"]) expect(Object.is(parseStatementAmount(text)!.cents, 0)).toBe(true);
   39    });
   40  
   41    it.each([
   42      "1,23", "1.234", "abc", "", "   ", "10000000.01", "99999999999999999999", ".5", "5.", "1,2345", "12,34.00", "--5", "-5-",
   43      "(-5)", "(5", "5)", "$$5", "5 000", "$ 5", "1e3", "0x10", "Infinity", "CR", "$", "-", "5.00 CRDR", "5USD",
   44    ])("rejects %j", (text) => {
   45      expect(parseStatementAmount(text)).toBeNull();
   46    });
   47  });
   48  
   49  describe("parseStatementDate", () => {
   50    it.each([
   51      ["2026-03-05", "2026-03-05"], [" 2026-03-05 ", "2026-03-05"], ["2026-03-05 14:30:00", "2026-03-05"],
   52      ["2026-03-05T14:30:00Z", "2026-03-05"], ["3/5/2026", "2026-03-05"], ["03/05/2026", "2026-03-05"], ["3/5/26", "2026-03-05"],
   53      ["3-5-2026", "2026-03-05"], ["03-05-26", "2026-03-05"], ["2/29/2028", "2028-02-29"], ["12/31/2025", "2025-12-31"],
   54    ])("reads %s", (text, date) => {
   55      expect(parseStatementDate(text)).toBe(date);
   56    });
   57  
   58    it.each([
   59      "2026-02-30", "13/01/2026", "2/29/2026", "0/1/2026", "1/0/2026", "2026-13-01", "", "abc", "1/5", "3/5-2026",
   60      "2026-3-5", "2026/03/05", "3/5/026", "2026-03-05x", "2026-03-05 later", "Jan 5, 2026", "1,23",
   61    ])("rejects %j", (text) => {
   62      expect(parseStatementDate(text)).toBeNull();
   63    });
   64  });
   65  
   66  describe("parseCsv", () => {
   67    const cells = (text: string) => parseCsv(text).map((r) => r.cells);
   68  
   69    it("reads quotes, doubled quotes, delimiters and line breaks in cells", () => {
   70      expect(parseCsv('a,b,c\n"x,y","say ""hi""","two\nlines"\nd,e,f\n')).toEqual([
   71        { line: 1, cells: ["a", "b", "c"] },
   72        { line: 2, cells: ["x,y", 'say "hi"', "two\nlines"] },
   73        { line: 4, cells: ["d", "e", "f"] },
   74      ]);
   75    });
   76  
   77    it("keeps a quote i
```

## Turn 6 (tool_calls)

### Thinking

Now I have a good understanding of the file. Let me now implement each function one by one.

1. `cleanDescription` - Replace control characters with space, collapse whitespace, trim, cut to MAX_DESCRIPTION code points.
2. `findHeader` - Find the header among first 20 records.
3. `longestTextColumn` - Find the column with greatest total trimmed cell length.
4. `guessColumns` - Guess columns without header.
5. `guessCsvMapping` - Combine findHeader and guessColumns, determine positiveIs.
6. `csvRows` - Process records into ImportRow objects.

Let me start implementing each function:

### cleanDescription
- Replace each control character (/\p{Cc}/gu) with a space
- Collapse runs of whitespace to one space
- Trim
- Cut to first MAX_DESCRIPTION code points (using Array.from to avoid splitting surrogate pairs)

### findHeader
- Look at first 20 records
- For each record, check if its cells (trimmed, lower case) hold:
  - A name from DATE_NAMES
  - AND either a name from AMOUNT_NAMES OR both one from OUT_NAMES and one from IN_NAMES
- Return the first such record's column mapping
- For each column, find the earliest name from each list
- If both out and in are there, amount is "split"
- description is the column of DESCRIPTION_NAMES or -1

### longestTextColumn
- Of columns not in `used`, find the one with greatest total trimmed cell length
- Lowest index on tie
- -1 if no unused column has any text

### guessColumns
- From first record only
- date = first column where parseStatementDate is not null
- amount = {kind: "single"} at first other column where parseStatementAmount is not null
- description = longestTextColumn([first record], {date, amount})
- headerRow = -1
- null without records, a date, or an amount

### guessCsvMapping
- columns = findHeader(records) ?? guessColumns(records)
- description of -1 replaced by longestTextColumn(records after headerRow, date and amount/out/in columns)
- For single amount column: positiveIs is "out" only if type is "credit" or "loan" and more than half of nonzero amounts are positive; else "in"
- A split needs no positiveIs

### csvRows
- Process records after headerRow (all for -1)
- date = parseStatementDate of date cell
- For single column: amount = parseStatementAmount of it
- For split: parse both cells; a cell counts if nonzero; exactly one must count
- Sign: if explicit, it decides; else single: written sign if positiveIs "in", reversed if "out"; else split: out gives negative absolute, in gives positive
- Skip when: no valid date, no amount, zero amount, or both split cells nonzero
- description = cleanDescription of description cell ("" when -1 or missing)

Let me implement these carefully:

```typescript
function cleanDescription(text: string): string {
  // Replace control characters with space
  let result = text.replace(/\p{Cc}/gu, " ");
  // Collapse runs of whitespace to one space
  result = result.replace(/\s+/g, " ");
  // Trim
  result = result.trim();
  // Cut to first MAX_DESCRIPTION code points
  const chars = Array.from(result);
  if (chars.length > MAX_DESCRIPTION) {
    result = chars.slice(0, MAX_DESCRIPTION).join("");
  }
  return result;
}
```

```typescript
function findHeader(records: CsvRecord[]): CsvColumns | null {
  const limit = Math.min(records.length, 20);
  for (let i = 0; i < limit; i++) {
    const cells = records[i].cells;
    const lowerCells = cells.map((c) => c.trim().toLowerCase());
    
    // Find date column
    let dateCol = -1;
    for (const name of DATE_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { dateCol = idx; break; }
    }
    if (dateCol === -1) continue;
    
    // Find amount-related columns
    let amountNameCol = -1;
    for (const name of AMOUNT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { amountNameCol = idx; break; }
    }
    
    let outCol = -1;
    for (const name of OUT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { outCol = idx; break; }
    }
    
    let inCol = -1;
    for (const name of IN_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { inCol = idx; break; }
    }
    
    // Check if we have amount info
    const hasAmountName = amountNameCol !== -1;
    const hasOut = outCol !== -1;
    const hasIn = inCol !== -1;
    
    if (!hasAmountName && !(hasOut && hasIn)) continue;
    
    // Find description column
    let descCol = -1;
    for (const name of DESCRIPTION_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { descCol = idx; break; }
    }
    
    // Build the columns
    let amount: CsvColumns["amount"];
    if (hasAmountName || (!hasOut || !hasIn)) {
      // Single amount column - use the amount name column if present, otherwise prefer out or in
      if (hasAmountName) {
        amount = { kind: "single", column: amountNameCol };
      } else {
        // Use the out column (or in if out isn't there but in is - but we need both for split)
        // Actually if we're here, we have hasAmountName=false and (hasOut && hasIn) is false
        // So we have either hasOut but not hasIn, or hasIn but not hasOut
        // Use whichever we have
        amount = { kind: "single", column: hasOut ? outCol : inCol };
      }
    } else {
      // Split
      amount = { kind: "split", out: outCol, in: inCol };
    }
    
    return {
      headerRow: i,
      date: dateCol,
      description: descCol,
      amount,
    };
  }
  return null;
}
```

Wait, let me re-read the spec more carefully:

"The header among the first 20 records: the first one whose cells (trimmed, lower case) hold a name of DATE_NAMES and either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of IN_NAMES."

So the condition is:
- Has a date name
- AND (has an amount name OR (has an out name AND has an in name))

"In it, each column is the cell matching the earliest name of its list (list order is the preference, not column order). If both out and in are there the amount is 'split', even when an amount name is there too."

So if both out and in are present, it's always "split", even if an amount name is also there.

So the amount determination:
- If both out and in are present: "split"
- Otherwise (only amount name, or only out, or only in): "single" with the appropriate column

Let me reconsider:
- If both out and in are there → split
- Else if amount name is there → single with amount name column
- Else if out is there → single with out column
- Else if in is there → single with in column

But wait, the condition for the record to be a header is:
- Has date name AND (has amount name OR (has out AND has in))

So if we have date + out (but not in), that doesn't qualify. We need either amount name OR (both out and in).

So the valid cases:
1. date + amount name → single with amount name column
2. date + out + in (regardless of amount name) → split

Let me re-read: "either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of IN_NAMES"

So: (has amount name) OR (has out AND has in)

And: "If both out and in are there the amount is 'split', even when an amount name is there too."

So:
- If has out AND has in → split
- Else if has amount name → single with amount name column
- Else → shouldn't happen because of the condition

Wait, but what about the case where we have date + amount name + out (but not in)? That qualifies (has amount name), and since we don't have both out and in, it's single with the amount name column.

And date + amount name + out + in? That qualifies (has amount name, AND has both out and in), and since we have both out and in, it's split.

OK so my logic is:
1. Check if has out AND has in → split

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":350,"end_line":436}
```

→

```
  350  // FACTORY:END csv-rows
  351  
  352  // FACTORY:BEGIN leading-date
  353  /**
  354   * The date a statement line starts with (leading whitespace allowed), and the rest of the line
  355   * after it, or null. Forms: "M/D", "M/D/YY" (year 20YY), "M/D/YYYY", and a month name followed by
  356   * a day, "Jan 5", optionally with ", 2026" ("Jan 5, 2026"). Month names: any of MONTH_NAMES in
  357   * full, its first three letters, or "sept", any letter case, optionally followed by ".". The date
  358   * must be followed by whitespace or the end of the line. month must be 1 to 12 and day 1 to 31
  359   * (whether the day exists in the month is not checked here). year is null when not written.
  360   */
  361  function leadingDate(line: string): LeadingDate | null {
  362    throw new Error("not implemented");
  363  }
  364  // FACTORY:END leading-date
  365  
  366  // FACTORY:BEGIN trailing-money
  367  /**
  368   * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
  369   * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
  370   * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
  371   * (any case) belongs to the money token before it. Take money tokens from the end while they
  372   * last. amounts are in line order; text is the remaining tokens joined with one space.
  373   */
  374  function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  375    throw new Error("not implemented");
  376  }
  377  // FACTORY:END trailing-money
  378  
  379  // FACTORY:BEGIN heading-direction
  380  /**
  381   * The direction a section heading announces, or null to leave the section unchanged. null for a
  382   * line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere). Else,
  383   * matching whole words or phrases without regard to case: any of IN_HEADINGS means "in", any of
  384   * OUT_HEADINGS means "out"; both or neither give null.
  385   */
  386  function headingDirection(line: string): Direction | null {
  387    throw new Error("not implemented");
  388  }
  389  // FACTORY:END heading-direction
  390  
  391  // FACTORY:BEGIN resolve-year
  392  /**
  393   * The date with the given month and day in the latest year that makes it on or before `endDate`
  394   * (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
  395   */
  396  function resolveYear(month: number, day: number, endDate: string): string | null {
  397    throw new Error("not implemented");
  398  }
  399  // FACTORY:END resolve-year
  400  
  401  // FACTORY:BEGIN statement-direction
  402  /**
  403   * Whether a statement row is money in or out. The first that applies:
  404   * 1. amount.explicit;
  405   * 2. amount.cents < 0 (written with a minus or parentheses): "out" for "checking" and "savings",
  406   *    "in" for "credit" and "loan";
  407   * 3. balance and previousBalance are both not null and balance - previousBalance equals plus or
  408   *    minus Math.abs(amount.cents): for "checking" and "savings" a rise is "in" and a fall "out";
  409   *    for "credit" and "loan" the balance is what is owed, so a rise is "out" and a fall "in";
  410   * 4. section, if not null;
  411   * 5. "out".
  412   */
  413  function statementDirection(amount: ParsedAmount, type: Account["type"], balance: number | null, previousBalance: number | null, section: Direction | null): Direction {
  414    throw new Error("not implemented");
  415  }
  416  // FACTORY:END statement-direction
  417  
  418  // FACTORY:BEGIN statement-rows
  419  /**
  420   * The transactions in the text lines of a statement. Line numbers are 1-based.
  421   * For each line: if leadingDate(line) is null, only update the section: headingDirection(line),
  422   * if not null, becomes the current section. Otherwise it is a transaction lin
```

## Turn 7 (tool_calls)

### Thinking

Now I have the full picture. Let me implement each function carefully.

Let me start with `cleanDescription`:

### Reply

Now I'll implement each function. Let me start with `cleanDescription`:

### Tool write_function

```
{"marker":"clean-description","code":"function cleanDescription(text: string): string {\n  // Replace each control character with a space\n  let result = text.replace(/\\p{Cc}/gu, \" \");\n  // Collapse runs of whitespace to one space\n  result = result.replace(/\\s+/g, \" \");\n  // Trim\n  result = result.trim();\n  // Cut to first MAX_DESCRIPTION code points (Array.from avoids splitting surrogate pairs)\n  if (result.length > 0) {\n    const chars = Array.from(result);\n    if (chars.length > MAX_DESCRIPTION) {\n      result = chars.slice(0, MAX_DESCRIPTION).join(\"\");\n    }\n  }\n  return result;\n}"}
```

→

```
OK: wrote 21 lines between the clean-description markers; still to write: find-header, longest-text-column, guess-columns, guess-csv-mapping, csv-rows
```

## Turn 8 (tool_calls)

### Thinking

Now let me implement `findHeader`. I need to be careful about the logic:

1. Look at first 20 records
2. For each record, check if cells (trimmed, lower case) hold:
   - A name from DATE_NAMES
   - AND either a name from AMOUNT_NAMES OR (both one from OUT_NAMES AND one from IN_NAMES)
3. Return the first such record's column mapping
4. For each column, find the earliest name from each list
5. If both out and in are present → "split"
6. description is the column of DESCRIPTION_NAMES or -1

Let me think about the amount column logic more carefully:
- If both out and in are there → split (even if amount name is also there)
- Otherwise, we need an amount name → single with that column
- Wait, but the condition is "has amount name OR (has both out and in)". So if we have date + amount name (but no out or in), that's valid. The amount would be single with the amount name column.

But what about date + amount name + out (but not in)? That's valid (has amount name), and since we don't have both out and in, it's single with the amount name column.

What about date + out + in (no amount name)? That's valid (has both out and in), and it's split.

So my logic:
- If has out AND has in → split
- Else → single with amount name column (which must exist because of the condition)

Wait, but what if we have date + amount name + out + in? That's valid. We have both out and in, so it's split.

What if we have date + amount name only? That's valid. We don't have both out and in, so it's single with the amount name column.

What if we have date + out + in only (no amount name)? That's valid. We have both out and in, so it's split.

OK so:
- If has out AND has in → split
- Else → single with amount name column

But wait, what if we have date + amount name + out (no in)? That's valid. We don't have both out and in, so it's single with the amount name column. Good.

What if we have date + amount name + in (no out)? Same thing.

So the logic is:
1. Find date column (earliest from DATE_NAMES)
2. Find amount name column (earliest from AMOUNT_NAMES)
3. Find out column (earliest from OUT_NAMES)
4. Find in column (earliest from IN_NAMES)
5. If has date AND (has amount name OR (has out AND has in)) → valid header
6. If has out AND has in → split with out and in columns
7. Else → single with amount name column

Let me also handle the description column:
- Find description column (earliest from DESCRIPTION_NAMES), or -1

Now let me implement:

### Tool write_function

```
{"marker":"find-header","code":"function findHeader(records: CsvRecord[]): CsvColumns | null {\n  const limit = Math.min(records.length, 20);\n  for (let i = 0; i < limit; i++) {\n    const lowerCells = records[i].cells.map((c) => c.trim().toLowerCase());\n\n    // Find date column (earliest name from DATE_NAMES)\n    let dateCol = -1;\n    for (const name of DATE_NAMES) {\n      const idx = lowerCells.indexOf(name);\n      if (idx !== -1) { dateCol = idx; break; }\n    }\n    if (dateCol === -1) continue;\n\n    // Find amount name column\n    let amountNameCol = -1;\n    for (const name of AMOUNT_NAMES) {\n      const idx = lowerCells.indexOf(name);\n      if (idx !== -1) { amountNameCol = idx; break; }\n    }\n\n    // Find out column\n    let outCol = -1;\n    for (const name of OUT_NAMES) {\n      const idx = lowerCells.indexOf(name);\n      if (idx !== -1) { outCol = idx; break; }\n    }\n\n    // Find in column\n    let inCol = -1;\n    for (const name of IN_NAMES) {\n      const idx = lowerCells.indexOf(name);\n      if (idx !== -1) { inCol = idx; break; }\n    }\n\n    // Must have date AND (amount name OR both out and in)\n    const hasAmountName = amountNameCol !== -1;\n    const hasOut = outCol !== -1;\n    const hasIn = inCol !== -1;\n    if (!hasAmountName && !(hasOut && hasIn)) continue;\n\n    // Find description column\n    let descCol = -1;\n    for (const name of DESCRIPTION_NAMES) {\n      const idx = lowerCells.indexOf(name);\n      if (idx !== -1) { descCol = idx; break; }\n    }\n\n    // Determine amount type\n    let amount: CsvColumns[\"amount\"];\n    if (hasOut && hasIn) {\n      amount = { kind: \"split\", out: outCol, in: inCol };\n    } else {\n      amount = { kind: \"single\", column: amountNameCol! };\n    }\n\n    return { headerRow: i, date: dateCol, description: descCol, amount };\n  }\n  return null;\n}"}
```

→

```
OK: wrote 67 lines between the find-header markers; still to write: longest-text-column, guess-columns, guess-csv-mapping, csv-rows
```

## Turn 9 (tool_calls)

### Thinking

Now let me implement `longestTextColumn`:

### Tool write_function

```
{"marker":"longest-text-column","code":"function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {\n  // Determine the number of columns from the first record\n  if (records.length === 0) return -1;\n  const numCols = records[0].cells.length;\n\n  let bestCol = -1;\n  let bestTotal = -1;\n\n  for (let col = 0; col < numCols; col++) {\n    if (used.has(col)) continue;\n\n    let total = 0;\n    for (const record of records) {\n      const cell = record.cells[col];\n      if (cell !== undefined) {\n        total += cell.trim().length;\n      }\n    }\n\n    if (total > bestTotal) {\n      bestTotal = total;\n      bestCol = col;\n    }\n  }\n\n  // -1 if no unused column has any text\n  return bestTotal > 0 ? bestCol : -1;\n}"}
```

→

```
OK: wrote 32 lines between the longest-text-column markers; still to write: guess-columns, guess-csv-mapping, csv-rows
```

## Turn 10 (tool_calls)

### Thinking

Now let me implement `guessColumns`. The spec says:
- From the first record only
- date = first column where parseStatementDate is not null
- amount = {kind: "single"} at the first other column where parseStatementAmount is not null
- description = longestTextColumn([first record], {date, amount}) (may be -1)
- headerRow = -1
- null without records, a date, or an amount

Important: "the first other column" means the first column that is NOT the date column.

### Tool write_function

```
{"marker":"guess-columns","code":"function guessColumns(records: CsvRecord[]): CsvColumns | null {\n  if (records.length === 0) return null;\n\n  const first = records[0];\n  const cells = first.cells;\n\n  // Find date column: first column where parseStatementDate is not null\n  let dateCol = -1;\n  for (let col = 0; col < cells.length; col++) {\n    if (parseStatementDate(cells[col]) !== null) {\n      dateCol = col;\n      break;\n    }\n  }\n  if (dateCol === -1) return null;\n\n  // Find amount column: first OTHER column where parseStatementAmount is not null\n  let amountCol = -1;\n  for (let col = 0; col < cells.length; col++) {\n    if (col === dateCol) continue;\n    if (parseStatementAmount(cells[col]) !== null) {\n      amountCol = col;\n      break;\n    }\n  }\n  if (amountCol === -1) return null;\n\n  // description = longestTextColumn([first record], {date, amount})\n  const used = new Set<number>([dateCol, amountCol]);\n  const descCol = longestTextColumn([first], used);\n\n  return {\n    headerRow: -1,\n    date: dateCol,\n    description: descCol,\n    amount: { kind: \"single\", column: amountCol },\n  };\n}"}
```

→

```
OK: wrote 44 lines between the guess-columns markers; still to write: guess-csv-mapping, csv-rows
```

## Turn 11 (tool_calls)

### Thinking

Now let me implement `guessCsvMapping`. The spec says:
- columns = findHeader(records) ?? guessColumns(records)
- description of -1 is replaced by longestTextColumn(records after headerRow, the date and amount (or out and in) columns)
- For a single amount column, positiveIs is "out" only if type is "credit" or "loan" and more than half of the nonzero amounts in that column (records after headerRow that parse) are positive; else "in"
- A split needs no positiveIs

Let me think about the implementation:

1. Try findHeader first, fall back to guessColumns
2. If description is -1, replace it with longestTextColumn
3. For single amount, determine positiveIs

For step 2, I need to get records after headerRow. If headerRow is -1, that's all records.

For step 3, I need to:
- Check if type is "credit" or "loan"
- Count nonzero amounts in the column (records after headerRow that parse)
- If more than half are positive, positiveIs is "out", else "in"

Wait, let me re-read: "positiveIs is 'out' only if type is 'credit' or 'loan' and more than half of the nonzero amounts in that column (records after headerRow that parse) are positive; else 'in'."

So:
- If type is "credit" or "loan" AND more than half of nonzero amounts are positive → positiveIs = "out"
- Otherwise → positiveIs = "in"

Let me implement:

### Tool write_function

```
{"marker":"guess-csv-mapping","code":"export function guessCsvMapping(records: CsvRecord[], type: Account[\"type\"]): CsvMapping | null {\n  // Try findHeader first, fall back to guessColumns\n  let columns = findHeader(records);\n  if (columns === null) {\n    columns = guessColumns(records);\n  }\n  if (columns === null) return null;\n\n  // Replace description of -1 with longestTextColumn\n  let description = columns.description;\n  if (description === -1) {\n    const recordsAfter = records.slice(columns.headerRow + 1);\n    const usedCols = new Set<number>([columns.date]);\n    if (columns.amount.kind === \"single\") {\n      usedCols.add(columns.amount.column);\n    } else {\n      usedCols.add(columns.amount.out);\n      usedCols.add(columns.amount.in);\n    }\n    description = longestTextColumn(recordsAfter, usedCols);\n  }\n\n  // Determine positiveIs for single amount\n  let amount: CsvMapping[\"amount\"];\n  if (columns.amount.kind === \"split\") {\n    amount = { kind: \"split\", out: columns.amount.out, in: columns.amount.in };\n  } else {\n    // Determine positiveIs\n    let positiveIs: \"in\" | \"out\" = \"in\";\n    if (type === \"credit\" || type === \"loan\") {\n      const recordsAfter = records.slice(columns.headerRow + 1);\n      let total = 0;\n      let positive = 0;\n      for (const record of recordsAfter) {\n        const cell = record.cells[columns.amount.column];\n        if (cell !== undefined) {\n          const parsed = parseStatementAmount(cell);\n          if (parsed !== null && parsed.cents !== 0) {\n            total++;\n            if (parsed.cents > 0) positive++;\n          }\n        }\n      }\n      if (total > 0 && positive > total / 2) {\n        positiveIs = \"out\";\n      }\n    }\n    amount = { kind: \"single\", column: columns.amount.column, positiveIs };\n  }\n\n  return { headerRow: columns.headerRow, date: columns.date, description, amount };\n}"}
```

→

```
OK: wrote 59 lines between the guess-csv-mapping markers; still to write: csv-rows
```

## Turn 12 (tool_calls)

### Thinking

Now let me implement `csvRows`. This is the most complex function. Let me break it down:

1. Process records after mapping.headerRow (all for -1)
2. Per record:
   - date = parseStatementDate of the date cell ("" when missing)
   - For single column: amount = parseStatementAmount of it
   - For split: parse both cells; a cell counts if nonzero; exactly one must count
   - Sign: 
     - If amount.explicit is set, it decides ("in" positive, "out" negative, using absolute value)
     - Else single column: written sign if positiveIs is "in", reversed if "out"
     - Else split: out column gives negative absolute value, in column gives positive one
   - Skip when: no valid date, no amount, zero amount, or both split cells nonzero
   - description = cleanDescription of description cell ("" when column is -1 or missing)
3. Rows keep file order
4. skippedLines are the line numbers of skipped records

Let me think about the sign logic more carefully:

For single column:
- If amount.explicit is "in": positive (use absolute value)
- If amount.explicit is "out": negative (use absolute value)
- Else (no explicit):
  - If positiveIs is "in": use the written sign (so negative stays negative, positive stays positive)
  - If positiveIs is "out": reverse the sign (so negative becomes positive, positive becomes negative)

Wait, let me re-read: "the written sign if positiveIs is 'in', reversed if 'out'"

So if positiveIs is "in":
- The amount's sign is the written sign. So if the cell says "-5.00", the amount is -500.
- If the cell says "5.00", the amount is 500.

If positiveIs is "out":
- Reverse the sign. So if the cell says "-5.00", the amount is 500 (reversed from -500).
- If the cell says "5.00", the amount is -500 (reversed from 500).

For split:
- "the out column gives a negative absolute value, the in column gives a positive one"
- So if the out cell parses to 500 (absolute), the amount is -500
- If the in cell parses to 700 (absolute), the amount is 700

Wait, but what about the sign in the cell? For split, we're told "a cell counts if it parses to nonzero cents". So we parse both cells. One of them should parse to nonzero, the other should parse to zero (or not parse at all).

Actually, re-reading: "a cell counts if it parses to nonzero cents; exactly one of the two must count, and it is the amount."

So:
- Parse out cell: if nonzero, it's the amount source
- Parse in cell: if nonzero, it's the amount source
- Exactly one must count (be nonzero)

For the sign:
- "the out column gives a negative absolute value" → take the absolute value of the parsed amount and negate it
- "the in column gives a positive one" → take the absolute value of the parsed amount (keep positive)

Wait, but what about explicit? "if amount.explicit is set, it decides ('in' positive, 'out' negative, using the absolute value)"

So for split with explicit:
- If explicit is "in": positive (absolute value)
- If explicit is "out": negative (absolute value)

Hmm, but for split, which cell has the explicit? Let me think...

Actually, I think for split, the explicit would be on whichever cell has the nonzero amount. Let me re-read the spec:

"For a split, parse both cells; a cell counts if it parses to nonzero cents; exactly one of the two must count, and it is the amount. Sign: if amount.explicit is set, it decides..."

So we parse both cells. One of them has nonzero cents. That's the amount. Then we check if that parsed amount has explicit set.

Wait, but the ParsedAmount type has both cents and explicit. So when we parse the out cell, we get a ParsedAmount. If it's nonzero, we use its explicit to determine the sign.

Actually, let me re-read more carefully:

"Sign: if amount.explicit is set, it decides ('in' positive, 'out' negative, using the absolute value). Else, single column: the written sign if positiveIs is 'in', reversed if 'out'. Else, split: the out column gives a negative absolute value, the in column gives a positive one."

So:
1. If the parsed amount has explicit set:
   - "in" → positive (abs value)
   - "out" → negative (-abs value)
2. Else if single column:
   - positiveIs "in" → written sign
   - positiveIs "out" → reversed sign
3. Else (split):
   - out column → negative absolute value
   - in column → positive absolute value

For the split case, we take the absolute value of the parsed cents and apply the sign based on which column it came from.

Let me also think about the "written sign" for single column with positiveIs "in". If the cell says "-5.00", parseStatementAmount returns {cents: -500, explicit: null}. The "written sign" is negative, so the amount is -500.

If the cell says "5.00", parseStatementAmount returns {cents: 500, explicit: null}. The "written sign" is positive, so the amount is 500.

For positiveIs "out", we reverse:
- "-5.00" → {cents: -500, explicit: null} → reverse → 500
- "5.00" → {cents: 500, explicit: null} → reverse → -500

Wait, but what about the case where the cell says "-5.00" and positiveIs is "out"? The written sign is negative, but positiveIs says positive values are "out" (money going out). So we reverse: -500 becomes 500 (positive, meaning money in).

Hmm, that seems right. If positiveIs is "out", then a positive value in the file means money out. So we need to negate it to get the app's sign convention (money out is negative).

Let me code this up:

```typescript
export function csvRows(records: CsvRecord[], mapping: CsvMapping): ReadResult {
  const rows: ImportRow[] = [];
  const skippedLines: number[] = [];

  const recordsAfter = mapping.headerRow === -1 ? records : records.slice(mapping.headerRow + 1);

  for (const record of recordsAfter) {
    // Get date cell
    const dateCell = record.cells[mapping.date] ?? "";
    const date = parseStatementDate(dateCell);
    if (date === null) {
      skippedLines.push(record.line);
      continue;
    }

    // Get amount
    let amountCents: number | null = null;
    let hasAmount = false;

    if (mapping.amount.kind === "single") {
      const cell = record.cells[mapping.amount.column] ?? "";
      const parsed = parseStatementAmount(cell);
      if (parsed === null) {
        skippedLines.push(record.line);
        continue;
      }
      hasAmount = true;
      amountCents = parsed.cents;

      // Apply sign logic
      if (parsed.explicit !== null) {
        // explicit decides: "in" positive, "out" negative, using absolute value
        amountCents = parsed.explicit === "in" ? Math.abs(parsed.cents) : -Math.abs(parsed.cents);
      } else if (mapping.amount.positiveIs === "out") {
        // Reverse the written sign
        amountCents = -parsed.cents;
      }
      // else positiveIs "in": use written sign (amountCents already has the sign)
    } else {
      // Split
      const outCell = record.cells[mapping.amount.out] ?? "";
      const inCell = record.cells[mapping.amount.in] ?? "";
      const outParsed = parseStatementAmount(outCell);
      const inParsed = parseStatementAmount(inCell);

      const outCounts = outParsed !== null && outParsed.cents !== 0;
      const inCounts = inParsed !== null && inParsed.cents !== 0;

      if (!outCounts && !inCounts) {
        // No amount
        skippedLines.push(record.line);
        continue;
      }
      if (outCounts && inCounts) {
        // Both nonzero
        skippedLines.push(record.line);
        continue;
      }

      hasAmount = true;

      if (outCounts) {
        // Out column: negative absolute value
        amountCents = -Math.abs(outParsed!.cents);
      } else {
        // In column: positive absolute value
        amountCents = inParsed!.cents; // already positive
        if (amountCents === 0) amountCents =

### Tool write_function

```
{"marker":"csv-rows","code":"export function csvRows(records: CsvRecord[], mapping: CsvMapping): ReadResult {\n  const rows: ImportRow[] = [];\n  const skippedLines: number[] = [];\n\n  const recordsAfter = mapping.headerRow === -1 ? records : records.slice(mapping.headerRow + 1);\n\n  for (const record of recordsAfter) {\n    // Get date cell (empty string when missing)\n    const dateCell = record.cells[mapping.date] ?? \"\";\n    const date = parseStatementDate(dateCell);\n    if (date === null) {\n      skippedLines.push(record.line);\n      continue;\n    }\n\n    // Get amount\n    let amountCents: number | null = null;\n    let hasAmount = false;\n\n    if (mapping.amount.kind === \"single\") {\n      const cell = record.cells[mapping.amount.column] ?? \"\";\n      const parsed = parseStatementAmount(cell);\n      if (parsed === null) {\n        skippedLines.push(record.line);\n        continue;\n      }\n      hasAmount = true;\n      amountCents = parsed.cents;\n\n      // Apply sign logic\n      if (parsed.explicit !== null) {\n        // explicit decides: \"in\" positive, \"out\" negative, using absolute value\n        amountCents = parsed.explicit === \"in\" ? Math.abs(parsed.cents) : -Math.abs(parsed.cents);\n      } else if (mapping.amount.positiveIs === \"out\") {\n        // Reverse the written sign\n        amountCents = -parsed.cents;\n      }\n      // else positiveIs \"in\": use written sign (already set)\n    } else {\n      // Split\n      const outCell = record.cells[mapping.amount.out] ?? \"\";\n      const inCell = record.cells[mapping.amount.in] ?? \"\";\n      const outParsed = parseStatementAmount(outCell);\n      const inParsed = parseStatementAmount(inCell);\n\n      const outCounts = outParsed !== null && outParsed.cents !== 0;\n      const inCounts = inParsed !== null && inParsed.cents !== 0;\n\n      if (!outCounts && !inCounts) {\n        skippedLines.push(record.line);\n        continue;\n      }\n      if (outCounts && inCounts) {\n        skippedLines.push(record.line);\n        continue;\n      }\n\n      hasAmount = true;\n\n      if (outCounts) {\n        // Out column: negative absolute value\n        amountCents = -Math.abs(outParsed!.cents);\n      } else {\n        // In column: positive absolute value\n        amountCents = inParsed!.cents;\n        if (amountCents === 0) amountCents = 0;\n      }\n    }\n\n    // Check for zero amount\n    if (!hasAmount || amountCents === 0) {\n      skippedLines.push(record.line);\n      continue;\n    }\n\n    // Get description\n    let description = \"\";\n    if (mapping.description !== -1) {\n      const descCell = record.cells[mapping.description];\n      if (descCell !== undefined) {\n        description = cleanDescription(descCell);\n      }\n    }\n\n    rows.push({ date, description, amountCents });\n  }\n\n  return { rows, skippedLines };\n}"}
```

→

```
OK: wrote 101 lines between the csv-rows markers; all functions written
```

## Stopped: every marker written
