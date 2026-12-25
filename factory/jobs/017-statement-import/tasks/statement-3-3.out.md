# implement statement-3-3

target: packages/shared/src/statement.ts
markers: statement-rows

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief to understand what I need to implement:

1. `statementRows` function that processes text lines from a statement
2. It takes `lines: string[]`, `type: Account["type"]`, and `endDate: string`
3. Returns `ReadResult` which is `{ rows: ImportRow[]; skippedLines: number[] }`

The logic:
- For each line (1-based line numbers):
  - If `leadingDate(line)` is null, only update the section via `headingDirection(line)`
  - If `leadingDate(line)` is not null, it becomes the current section
  - Otherwise it's a transaction line:
    - After the date, drop an optional second date (leadingDate of the rest)
    - `{text, amounts} = trailingMoney(what remains)`. The first amount is the amount; if there are several, the last one is the running balance (its cents), else balance is null
    - The date: `isoDate(year, month, day)` when year is written, else `resolveYear(month, day, endDate)`
    - The line gives no row and is listed in skippedLines if: date is null, there is no amount, amount is zero, or text is ""
    - Otherwise: `direction = statementDirection(amount, type, balance, previousBalance, section)` and the row is `{date, description: cleanDescription(text), amountCents: absolute amount, negative for "out"}`
  - Text on following lines is ignored (this seems to mean that once we process a transaction line, we don't look at subsequent lines for that transaction - but actually I think this means we process lines sequentially, one at a time)
  - Rows keep line order

Let me trace through the logic more carefully:

1. Initialize `section` to null (or some default?)
2. Initialize `previousBalance` to null
3. For each line with 1-based index `i`:
   - Parse the leading date to extract month, day, year, and remaining text
   - If year is provided, use `isoDate` directly; otherwise call `resolveYear` with the month, day, and endDate
   - Extract the rest of the line after the date and any optional second date
   - Parse trailing money to get text and amounts array
   - Determine if this line should be skipped based on date validity, amount presence, zero amounts, or empty text
   - If not skipped, calculate the direction and create the row with the parsed information
   - Track the previous balance for the next iteration

I'm realizing the flow involves parsing the date first, then extracting the remaining content after removing any secondary date, and finally processing the monetary amounts from what's left. The key is that `leadingDate` returns the parsed date components plus the rest of the string, and I need to check if there's another date in that remainder before parsing the money. I need to clarify what "becomes the current section" means in the context of the algorithm. Looking at the description more carefully, when `leadingDate(line)` returns null, I only update the section via `headingDirection(line)`. But when it's not null, that line itself becomes the current section, which seems to override the heading direction. Let me reconsider the logic: if there's a leading date, I should use that to determine the section rather than relying on the heading direction.

Now tracing through the actual implementation: for each line, I parse the leading date first. If it's null, I update the section from the heading direction and skip to the next line. When there is a leading date, that line establishes the current section, and then I need to extract the remaining text after the date components.

The remaining text might contain another date, so I check for a leading date in the rest and drop it if found. Then I parse the trailing money from what's left. The date for the row depends on whether the original leading date had a year—if it does, I use `isoDate` directly; otherwise I call `resolveYear` with the month, day, and end date. I extract the first amount as the transaction amount, and if there are multiple amounts, the last one becomes the running balance.

Now I need to determine when to skip a line: if the date is null, there are no amounts, the first amount is zero, or the text is empty. Otherwise, I calculate the direction using `statementDirection`, which takes the amount, account type, current balance, previous balance, and section. The row gets created with the date, cleaned description, and the absolute value of the amount in cents (negative if the direction is "out"). I track the previous balance as the absolute value of the current balance if it exists, then add the row to the results.

But I'm realizing the description doesn't clarify what happens when `leadingDate(line)` returns null—whether we skip the line or process it differently. Looking at the logic more carefully, when `leadingDate(line)` is null, I only update the section via `headingDirection(line)`. When it's not null, that line becomes the current section and gets processed as a transaction. The phrase "the line gives no row" refers to lines that are skipped entirely, not the section updates. So the flow is: if there's a leading date, process it as a transaction; if not, just update the section and move on.

For the section tracking, I need to initialize it to null and update it based on what `headingDirection` returns for non-transaction lines, while transaction lines establish their own section context.

When `leadingDate(line)` returns null, I only update the section and skip the line—no row gets created. When it's not null, that line becomes the current section and I process it as a transaction. The "otherwise" clause in the description refers to lines that have a leading date but aren't headings, which are the transaction lines I need to parse and convert to rows.

For the section variable, I'm tracking it across iterations. When I encounter a line with a leading date, that date's context becomes the new section for that transaction. For lines without a leading date, I update the section using `headingDirection` and move to the next line.

Now I need to parse the transaction line itself. After extracting the leading date, I check if there's a second date in the remaining text and strip it out if present. Then I parse the trailing money to get the description and amounts. The date for this transaction depends on whether the leading date included a year—if it did, I construct it directly; otherwise I resolve it against the end date. I take the first amount as the transaction amount, and if there are multiple amounts, the last one becomes the balance.

Next, I need to determine whether to skip this line. I skip it if the date is null, there are no amounts, the amount is zero, or the description is empty. Otherwise, I calculate the direction using the amount, account type, current balance, previous balance, and section. The row gets the date, cleaned description, and the absolute value of the amount in cents (negative if the direction is "out"). Then I update the previous balance to the absolute value of the current balance if it exists, and add the row to the results.

I'm noticing the description mentions "Text on following lines is ignored," which suggests that once I process a transaction line, I don't look at subsequent lines for that same transaction. This makes sense for a line-by-line processing model where each line is independent.

I should also consider edge cases: what if there are no amounts at all, or if the amounts array is empty? The condition `amounts.length === 0` would catch that. And if `amounts[0]` exists but `amounts[0].cents === 0`, I'd skip the line since the amount is zero. The description doesn't specify particular error handling, so I'll handle these cases silently by skipping the line rather than throwing errors.

For the balance tracking, I'm using the absolute value of the cents when it exists, or null otherwise. This gives me a consistent way to track the previous balance across iterations.

Now I'm ready to write the implementation. I need to be careful about not adding comments inside the body as specified. I'm also assuming `Account` is already imported in the file since it's referenced in the type signature.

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

Let me continue reading the file to see the rest of the code, especially the helper functions that I need.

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

## Turn 3 (tool_calls)

### Thinking

Let me continue reading to see the rest of the file, especially the `headingDirection` and `statementDirection` functions.

### Tool read_file

```
{"path":"packages/shared/src/statement.ts","start_line":800}
```

→

```
  800      // Check if it has exactly two decimals: "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"
  801      const hasTwoDecimals = /\.\d{2}[\)\u2212\-CRDR]*$/.test(lastToken);
  802      if (!hasTwoDecimals) break;
  803  
  804      const parsed = parseStatementAmount(lastToken);
  805      if (parsed === null) break;
  806  
  807      amounts.push(parsed);
  808      processedTokens.pop();
  809    }
  810  
  811    // amounts are in line order (they were collected from end, so reverse)
  812    amounts.reverse();
  813  
  814    // text is the remaining tokens joined with one space
  815    const text = processedTokens.join(" ");
  816  
  817    return { text, amounts };
  818  }
  819  // FACTORY:END trailing-money
  820  
  821  // FACTORY:BEGIN heading-direction
  822  /**
  823   * The direction a section heading announces, or null to leave the section unchanged. null for a
  824   * line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere). Else,
  825   * matching whole words or phrases without regard to case: any of IN_HEADINGS means "in", any of
  826   * OUT_HEADINGS means "out"; both or neither give null.
  827   */
  828  function headingDirection(line: string): Direction | null {
  829    // null for a line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere)
  830    if (leadingDate(line) !== null) return null;
  831    if (/\d/.test(line)) return null;
  832  
  833    const lower = line.trim().toLowerCase();
  834  
  835    let hasIn = false;
  836    let hasOut = false;
  837  
  838    for (const heading of IN_HEADINGS) {
  839      if (lower.includes(heading.toLowerCase())) {
  840        hasIn = true;
  841      }
  842    }
  843  
  844    for (const heading of OUT_HEADINGS) {
  845      if (lower.includes(heading.toLowerCase())) {
  846        hasOut = true;
  847      }
  848    }
  849  
  850    if (hasIn && hasOut) return null;
  851    if (hasIn) return "in";
  852    if (hasOut) return "out";
  853    return null;
  854  }
  855  // FACTORY:END heading-direction
  856  
  857  // FACTORY:BEGIN resolve-year
  858  /**
  859   * The date with the given month and day in the latest year that makes it on or before `endDate`
  860   * (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
  861   */
  862  function resolveYear(month: number, day: number, endDate: string): string | null {
  863    // The date with the given month and day in the latest year that makes it on or before `endDate`
  864    // (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
  865    const endYear = Number(endDate.slice(0, 4));
  866  
  867    for (let year = endYear; year >= endYear - 8; year--) {
  868      const date = isoDate(year, month, day);
  869      if (date !== null && date <= endDate) {
  870        return date;
  871      }
  872    }
  873  
  874    return null;
  875  }
  876  // FACTORY:END resolve-year
  877  
  878  // FACTORY:BEGIN statement-direction
  879  /**
  880   * Whether a statement row is money in or out. The first that applies:
  881   * 1. amount.explicit;
  882   * 2. amount.cents < 0 (written with a minus or parentheses): "out" for "checking" and "savings",
  883   *    "in" for "credit" and "loan";
  884   * 3. balance and previousBalance are both not null and balance - previousBalance equals plus or
  885   *    minus Math.abs(amount.cents): for "checking" and "savings" a rise is "in" and a fall "out";
  886   *    for "credit" and "loan" the balance is what is owed, so a rise is "out" and a fall "in";
  887   * 4. section, if not null;
  888   * 5. "out".
  889   */
  890  function statementDirection(amount: ParsedAmount, type: Account["type"], balance: number | null, previousBalance: number | null, section: Direction | null): Direction {
  891    // 1. amount.explicit
  892    if (amount.explicit === "in") return "i
```

## Turn 4 (tool_calls)

### Thinking

Good, now I have all the context. Let me also check the test file to understand the expected behavior better.

### Tool grep

```
{"pattern":"describe\\('statementRows|describe\\(\"statementRows","path":"packages/shared/src/statement.test.ts"}
```

→

```
packages/shared/src/statement.test.ts:195: describe("statementRows", () => {
```

## Turn 5 (tool_calls)

### Thinking

Let me read the test file to understand the expected behavior.

### Tool read_file

```
{"path":"packages/shared/src/statement.test.ts","start_line":195}
```

→

```
  195  describe("statementRows", () => {
  196    it("reads a checking statement with sections and ignores summary lines", () => {
  197      const lines = [
  198        "Test Bank Statement",
  199        "Beginning balance\t$1,000.00",
  200        "Deposits and additions",
  201        "01/05\tPayroll Acme\t2,000.00",
  202        "REF 12345",
  203        "Total deposits\t2,000.00",
  204        "Withdrawals",
  205        "01/07\t01/06\tCorner Grocery\t45.10",
  206        "1/9/26 Rent\t900.00",
  207        "Payments received",
  208        "Jan 12 Refund desk\t$10.00",
  209        "Ending balance\t2,064.90",
  210      ];
  211      expect(statementRows(lines, "checking", "2026-01-31")).toEqual({
  212        rows: [
  213          row("2026-01-05", "Payroll Acme", 200000),
  214          row("2026-01-07", "Corner Grocery", -4510),
  215          row("2026-01-09", "Rent", -90000),
  216          row("2026-01-12", "Refund desk", 1000),
  217        ],
  218        skippedLines: [],
  219      });
  220    });
  221  
  222    it("takes the first final amount and reads direction from the running balance", () => {
  223      const lines = [
  224        "03/01 Opening item 5.00 995.00",
  225        "03/02 Deposit slip 100.00 1,095.00",
  226        "03/03 Card shop 20.00 1,075.00",
  227        "03/04 Unrelated jump 1.00 9,000.00",
  228        "Deposits",
  229        "03/05 After jump 2.00 1.00",
  230      ];
  231      expect(statementRows(lines, "checking", "2026-03-31").rows.map((r) => r.amountCents)).toEqual([-500, 10000, -2000, -100, 200]);
  232    });
  233  
  234    it("flips the balance rule for money owed", () => {
  235      const lines = ["03/01 One 5.00 100.00", "03/02 Purchase 20.00 120.00", "03/03 Payment 50.00 70.00"];
  236      expect(statementRows(lines, "credit", "2026-03-31").rows.map((r) => r.amountCents)).toEqual([-500, -2000, 5000]);
  237    });
  238  
  239    it("reads a card statement with negative payments, two dates and CR", () => {
  240      const lines = [
  241        "PURCHASES",
  242        "Feb 3, 2026 Feb 4 Book shop 25.00",
  243        "02/05 02/06 AUTOPAY PAYMENT -300.00",
  244        "02/07 Online store (12.00)",
  245        "02/08 Store credit 4.00 CR",
  246        "02/09 Cash advance 40.00DR",
  247      ];
  248      expect(statementRows(lines, "credit", "2026-02-28").rows).toEqual([
  249        row("2026-02-03", "Book shop", -2500),
  250        row("2026-02-05", "AUTOPAY PAYMENT", 30000),
  251        row("2026-02-07", "Online store", 1200),
  252        row("2026-02-08", "Store credit", 400),
  253        row("2026-02-09", "Cash advance", -4000),
  254      ]);
  255      expect(statementRows(["02/05 Fee -3.00"], "savings", "2026-02-28").rows[0]!.amountCents).toBe(-300);
  256      expect(statementRows(["02/05 Fee 3.00-"], "loan", "2026-02-28").rows[0]!.amountCents).toBe(300);
  257    });
  258  
  259    it("dates a December to January statement", () => {
  260      const lines = ["12/30 Old year 1.00", "December 31 Eve 2.00", "01/02 New year 3.00"];
  261      expect(statementRows(lines, "checking", "2026-01-05").rows.map((r) => r.date)).toEqual(["2025-12-30", "2025-12-31", "2026-01-02"]);
  262      expect(statementRows(["2/29 Leap 1.00"], "checking", "2026-03-01").rows[0]!.date).toBe("2024-02-29");
  263      expect(statementRows(["3/1/2027 Later 1.00"], "checking", "2026-03-01").rows[0]!.date).toBe("2027-03-01");
  264    });
  265  
  266    it("lists only dated lines that give no row, and leaves sections for mixed headings", () => {
  267      const lines = [
  268        "01/02 No amount here",
  269        "Some text 5.00",
  270        "01/03 Whole number 5",
  271        "02/30 Bad day 5.00",
  272        "01/04 Zero 0.00",
  273        "01/05 9.99",
  274        "Deposits and withdrawals",
  275        "01/06 Still default 7.00",
  276        "Credits",
  277        "Page 2 of 3",
  278        "01/07 Still credits 8.00",
  279        "13/45 Not a dat
```

## Turn 6 (tool_calls)

### Thinking

Now I have a good understanding of the expected behavior. Let me trace through the first test case to verify my understanding:

Test 1:
```
lines = [
  "Test Bank Statement",           // line 1: no leadingDate, no headingDirection -> skip (no row)
  "Beginning balance\t$1,000.00",  // line 2: no leadingDate, has amount -> skip (has digit)
  "Deposits and additions",        // line 3: no leadingDate, headingDirection="in" -> update section to "in"
  "01/05\tPayroll Acme\t2,000.00", // line 4: leadingDate(01/05), section becomes... wait
]
```

Wait, let me re-read the description:
"For each line: if leadingDate(line) is null, only update the section: headingDirection(line), if not null, becomes the current section."

Hmm, this is confusing. Let me parse it more carefully:
- "if leadingDate(line) is null, only update the section: headingDirection(line)" - when there's no leading date, only update the section using headingDirection
- "if not null, becomes the current section" - when there IS a leading date, it becomes the current section

Wait, that doesn't make sense. Let me re-read:
"For each line: if leadingDate(line) is null, only update the section: headingDirection(line), if not null, becomes the current section. Otherwise it is a transaction line"

I think the grammar is:
- For each line:
  - if leadingDate(line) is null: only update the section via headingDirection(line)
  - if leadingDate(line) is not null: it (the leading date) becomes the current section. Otherwise it is a transaction line: ...

Wait, "Otherwise it is a transaction line" - this "otherwise" refers to what? Let me parse differently:

"For each line:
  - if leadingDate(line) is null, only update the section: headingDirection(line)
  - if [leadingDate(line) is] not null, [the line] becomes the current section. Otherwise it is a transaction line:
    - after the date..."

Hmm, that still doesn't make sense. Let me try yet another parsing:

"For each line:
  - if leadingDate(line) is null: only update the section via headingDirection(line)
  - if leadingDate(line) is not null:
    - [the leading date] becomes the current section
    - Otherwise [i.e., the rest after the date] is a transaction line:
      - ..."

Actually wait, I think I'm overcomplicating this. Let me re-read once more:

"For each line: if leadingDate(line) is null, only update the section: headingDirection(line), if not null, becomes the current section. Otherwise it is a transaction line:"

I think the structure is:
1. For each line:
   a. If leadingDate(line) is null:
      - Only update the section via headingDirection(line)
      - (No transaction row)
   b. If leadingDate(line) is not null:
      - The leading date becomes the current section (i.e., we use this date's context)
      - Otherwise [meaning: after handling the section] it is a transaction line:
        - ...process the transaction...

Actually, I think the simplest interpretation is:
- If leadingDate(line) is null: update section via headingDirection, no row
- If leadingDate(line) is not null: process as transaction line (the "becomes the current section" part might mean the date establishes the section context)

Wait, looking at the test case again:
```
"01/05\tPayroll Acme\t2,000.00",  // line 4
```
This has a leading date (01/05). The expected row is `{date: "2026-01-05", description: "Payroll Acme", amountCents: 200000}`.

And the section before this line was set by "Deposits and additions" (line 3) which has headingDirection = "in".

So the section "in" is used for this transaction. This makes sense if:
- Lines with leadingDate are transaction lines
- Lines without leadingDate update the section via headingDirection

Let me verify with the second test:
```
"03/01 Opening item 5.00 995.00",  // line 1
"03/02 Deposit slip 100.00 1,095.00",  // line 2
"03/03 Card shop 20.00 1,075.00",  // line 3
"03/04 Unrelated jump 1.00 9,000.00",  // line 4
"Deposits",  // line 5: headingDirection = "in"
"03/05 After jump 2.00 1.00",  // line 6
```

Expected amounts: [-500, 10000, -2000, -100, 200]

For line 1: "03/01 Opening item 5.00 995.00"
- leadingDate = {month: 3, day: 1, year: null, rest: "Opening item 5.00 995.00"}
- After dropping optional second date: rest = "Opening item 5.00 995.00"
- trailingMoney: amounts = [5.00, 995.00], text = "Opening item"
- First amount = 5.00 (500 cents)
- Last amount = 995.00 (99500 cents) -> balance = 99500
- previousBalance = null (no previous row)
- section = null (no previous heading)
- statementDirection(500, "checking", 99500, null, null):
  - explicit = null
  - cents = 500 > 0, not < 0
  - balance and previousBalance: previousBalance is null, so skip rule 3
  - section is null, skip rule 4
  - Default to "out"
- amountCents = -500 (negative for "out")
- previousBalance for next row = 99500

For line 2: "03/02 Deposit slip 100.00 1,095.00"
- leadingDate = {month: 3, day: 2, year: null, rest: "Deposit slip 100.00 1,095.00"}
- trailingMoney: amounts = [100.00, 1095.00], text = "Deposit slip"
- First amount = 100.00 (10000 cents)
- Last amount = 1095.00 (109500 cents) -> balance = 109500
- previousBalance = 99500
- statementDirection(10000, "checking", 109500, 99500, null):
  - explicit = null
  - cents = 10000 > 0, not < 0
  - balance - previousBalance = 109500 - 99500 = 10000
  - absAmount = 10000
  - diff = 10000 = absAmount, so rule 3 applies
  - type = "checking", diff > 0 -> "in"
- amountCents = 10000 (positive for "in")
- previousBalance = 109500

For line 3: "03/03 Card shop 20.00 1,075.00"
- leadingDate = {month: 3, day: 3, year: null, rest: "Card shop 20.00 1,075.00"}
- trailingMoney: amounts = [20.00, 1075.00], text = "Card shop"
- First amount = 20.00 (2000 cents)
- Last amount = 1075.00 (107500 cents) -> balance = 107500
- previousBalance = 109500
- statementDirection(2000, "checking", 107500, 109500, null):
  - explicit = null
  - cents = 2000 > 0, not < 0
  - balance - previousBalance = 107500 - 109500 = -2000


### Tool write_function

```
{"marker":"statement-rows","code":"export function statementRows(lines: string[], type: Account[\"type\"], endDate: string): ReadResult {\n  const rows: ImportRow[] = [];\n  const skippedLines: number[] = [];\n  let section: Direction | null = null;\n  let previousBalance: number | null = null;\n\n  for (let i = 0; i < lines.length; i++) {\n    const line = lines[i];\n    const leading = leadingDate(line);\n\n    if (leading === null) {\n      const dir = headingDirection(line);\n      if (dir !== null) {\n        section = dir;\n      }\n      continue;\n    }\n\n    let rest = leading.rest;\n    const secondDate = leadingDate(rest);\n    if (secondDate !== null) {\n      rest = secondDate.rest;\n    }\n\n    const { text, amounts } = trailingMoney(rest);\n\n    const date = leading.year !== null\n      ? isoDate(leading.year, leading.month, leading.day)\n      : resolveYear(leading.month, leading.day, endDate);\n\n    if (date === null || amounts.length === 0 || amounts[0].cents === 0 || text === \"\") {\n      skippedLines.push(i + 1);\n      continue;\n    }\n\n    const amount = amounts[0];\n    const balance = amounts.length > 1 ? amounts[amounts.length - 1].cents : null;\n    const direction = statementDirection(amount, type, balance, previousBalance, section);\n    const amountCents = direction === \"out\" ? -Math.abs(amount.cents) : Math.abs(amount.cents);\n\n    rows.push({\n      date,\n      description: cleanDescription(text),\n      amountCents,\n    });\n\n    previousBalance = balance !== null ? balance : null;\n  }\n\n  return { rows, skippedLines };\n}"}
```

→

```
OK: wrote 67 lines between the statement-rows markers; all functions written
```

## Stopped: every marker written
