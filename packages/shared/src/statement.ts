// Reading a bank statement (CSV records, or the text lines of a PDF) into rows to import. Pure: no
// zod, no Node imports, inputs never changed. Money is integer cents and never -0; dates are
// YYYY-MM-DD. Amounts in rows use the app's signs: money out negative, money in positive.
import type { Account, Transaction } from "./schemas.ts";

export const MAX_IMPORT_ROWS = 5000;
export type ImportRow = { date: string; description: string; amountCents: number };
/** skippedLines are 1-based and ascending. */
export type ReadResult = { rows: ImportRow[]; skippedLines: number[] };
/** cents keeps the written sign; explicit is set by a final CR ("in") or DR ("out"). */
export type ParsedAmount = { cents: number; explicit: "in" | "out" | null };
export type CsvRecord = { line: number; cells: string[] };
export type CsvAmount =
  | { kind: "single"; column: number; positiveIs: "in" | "out" }
  | { kind: "split"; out: number; in: number };
/** headerRow is an index into the records (-1 = no header); the others are column indexes. */
export type CsvMapping = { headerRow: number; date: number; description: number; amount: CsvAmount };
/** The columns found by findHeader or guessColumns. description is -1 when there is none. */
export type CsvColumns = {
  headerRow: number;
  date: number;
  description: number;
  amount: { kind: "single"; column: number } | { kind: "split"; out: number; in: number };
};
export type Direction = "in" | "out";
export type LeadingDate = { month: number; day: number; year: number | null; rest: string };
export type FullDate = { date: string; start: number; end: number };
export type ImportSummary = { importId: string; accountId: string; count: number; from: string; to: string };

/** Largest amount a statement may hold, in cents. */
const MAX_AMOUNT_CENTS = 1_000_000_000;
const MAX_DESCRIPTION = 200;
/** Header names, compared trimmed and in lower case, in order of preference. */
const DATE_NAMES = ["transaction date", "trans. date", "date", "posting date", "posted date", "post date"];
const DESCRIPTION_NAMES = ["description", "payee", "merchant", "name", "memo", "details"];
const AMOUNT_NAMES = ["amount", "transaction amount"];
const OUT_NAMES = ["debit", "withdrawal", "withdrawals", "money out"];
const IN_NAMES = ["credit", "deposit", "deposits", "money in"];
const MONTH_NAMES = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const IN_HEADINGS = ["deposits", "credits", "additions", "payments received", "refunds"];
const OUT_HEADINGS = ["withdrawals", "debits", "checks", "purchases", "fees", "interest charged"];

// FACTORY:BEGIN parse-statement-amount
/**
 * Reads one amount written by a bank, or null if the text is anything else. No float arithmetic
 * (build cents from the digit strings: whole * 100 + fraction padded to two digits). The text is
 * trimmed. Then, all of it must be:
 * - optionally, at the end, "CR" (explicit "in") or "DR" (explicit "out"), any letter case,
 *   with or without spaces before it; otherwise explicit is null;
 * - at most one sign: a leading "+", "-" or "\u2212" (minus sign); or a trailing "-" or "\u2212"; or
 *   parentheses around the number. All but "+" make cents negative;
 * - at most one "$", before or after a leading sign or "(" ("$-5", "-$5", "($5)", "$(5)");
 * - the number: digits, either plain or with comma groups of exactly three ("1,234,567"), then
 *   optionally "." and 1 or 2 digits. ".5", "1,23", "1.234" and inner spaces are null.
 * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is allowed). Zero is
 * cents 0, never -0. An empty text is null. Never throws.
 */
export function parseStatementAmount(text: string): ParsedAmount | null {
  throw new Error("not implemented");
}
// FACTORY:END parse-statement-amount

// FACTORY:BEGIN iso-date
/**
 * "YYYY-MM-DD" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years
 * included; else null.
 */
function isoDate(year: number, month: number, day: number): string | null {
  throw new Error("not implemented");
}
// FACTORY:END iso-date

// FACTORY:BEGIN parse-statement-date
/**
 * The trimmed text as YYYY-MM-DD, or null. Accepted, and nothing else:
 * - YYYY-MM-DD, alone or followed by a space or "T" and a time (the time starts with 1 or 2
 *   digits and ":"; whatever follows it is ignored);
 * - M/D/YYYY, M/D/YY (20YY), and both with "-" instead of "/" (the two separators must match).
 *   M and D are 1 or 2 digits.
 * It must be a real calendar date (use isoDate).
 */
export function parseStatementDate(text: string): string | null {
  throw new Error("not implemented");
}
// FACTORY:END parse-statement-date

// FACTORY:BEGIN delimiter-of
/**
 * The delimiter of a CSV text: whichever of ",", ";" and tab occurs most often outside double
 * quotes in the first non-blank line; "," on a tie, or when none occurs. A line ends at CR or LF
 * outside quotes. Blank means only whitespace.
 */
function delimiterOf(text: string): "," | ";" | "\t" {
  throw new Error("not implemented");
}
// FACTORY:END delimiter-of

// FACTORY:BEGIN parse-csv
/**
 * The records of a CSV text, each with the 1-based line it starts on. A leading BOM (U+FEFF) is
 * dropped. The delimiter is delimiterOf(text). A cell that starts with a double quote is quoted:
 * it may hold delimiters and line breaks, and "" means one quote; characters after the closing
 * quote up to the delimiter are kept as they are. A quote elsewhere in a cell is an ordinary
 * character. CRLF, LF and CR each end a record and each count as one line, also inside quotes
 * (where the cell keeps the characters as written). Blank lines (whose text is only whitespace)
 * are dropped but still counted. An unclosed quote runs to the end of the text. Cells are not
 * trimmed. A final line break adds no record. Never throws.
 */
export function parseCsv(text: string): CsvRecord[] {
  throw new Error("not implemented");
}
// FACTORY:END parse-csv

// FACTORY:BEGIN clean-description
/**
 * A description from bank text: each control character (/\p{Cc}/gu) replaced by a space, runs of
 * whitespace collapsed to one space, trimmed, then cut to the first MAX_DESCRIPTION code points
 * (Array.from, so a surrogate pair is never split).
 */
function cleanDescription(text: string): string {
  throw new Error("not implemented");
}
// FACTORY:END clean-description

// FACTORY:BEGIN find-header
/**
 * The header among the first 20 records: the first one whose cells (trimmed, lower case) hold a
 * name of DATE_NAMES and either a name of AMOUNT_NAMES or both one of OUT_NAMES and one of
 * IN_NAMES. null if none. In it, each column is the cell matching the earliest name of its list
 * (list order is the preference, not column order). If both out and in are there the amount is
 * "split", even when an amount name is there too. headerRow is the record's index; description is
 * the column of DESCRIPTION_NAMES, or -1.
 */
function findHeader(records: CsvRecord[]): CsvColumns | null {
  throw new Error("not implemented");
}
// FACTORY:END find-header

// FACTORY:BEGIN longest-text-column
/**
 * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
 * `records`; the lowest index on a tie. -1 if no unused column has any text.
 */
function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  throw new Error("not implemented");
}
// FACTORY:END longest-text-column

// FACTORY:BEGIN guess-columns
/**
 * Columns of a file without a header, from the first record only: date is the first column where
 * parseStatementDate is not null; amount is {kind: "single"} at the first other column where
 * parseStatementAmount is not null; description is longestTextColumn([first record], {date,
 * amount}) (may be -1). headerRow is -1. null without records, a date or an amount.
 */
function guessColumns(records: CsvRecord[]): CsvColumns | null {
  throw new Error("not implemented");
}
// FACTORY:END guess-columns

// FACTORY:BEGIN guess-csv-mapping
/**
 * The guessed column choice, or null. columns = findHeader(records) ?? guessColumns(records). A
 * description of -1 is replaced by longestTextColumn(records after headerRow, the date and amount
 * (or out and in) columns). For a single amount column, positiveIs is "out" only if `type` is
 * "credit" or "loan" and more than half of the nonzero amounts in that column (records after
 * headerRow that parse) are positive; else "in". A split needs no positiveIs.
 */
export function guessCsvMapping(records: CsvRecord[], type: Account["type"]): CsvMapping | null {
  throw new Error("not implemented");
}
// FACTORY:END guess-csv-mapping

// FACTORY:BEGIN csv-rows
/**
 * The rows of the records after mapping.headerRow (all of them for -1). Per record: date =
 * parseStatementDate of the date cell; a missing cell is "". For a single column, amount =
 * parseStatementAmount of it. For a split, parse both cells; a cell counts if it parses to nonzero
 * cents; exactly one of the two must count, and it is the amount. Sign: if amount.explicit is set,
 * it decides ("in" positive, "out" negative, using the absolute value). Else, single column: the
 * written sign if positiveIs is "in", reversed if "out". Else, split: the out column gives a
 * negative absolute value, the in column a positive one.
 * A record is skipped, and its `line` listed in skippedLines, when: no valid date, no amount, a
 * zero amount, or both split cells nonzero. description = cleanDescription of the description cell
 * ("" when the column is -1 or missing). Rows keep file order.
 */
export function csvRows(records: CsvRecord[], mapping: CsvMapping): ReadResult {
  throw new Error("not implemented");
}
// FACTORY:END csv-rows

// FACTORY:BEGIN leading-date
/**
 * The date a statement line starts with (leading whitespace allowed), and the rest of the line
 * after it, or null. Forms: "M/D", "M/D/YY" (year 20YY), "M/D/YYYY", and a month name followed by
 * a day, "Jan 5", optionally with ", 2026" ("Jan 5, 2026"). Month names: any of MONTH_NAMES in
 * full, its first three letters, or "sept", any letter case, optionally followed by ".". The date
 * must be followed by whitespace or the end of the line. month must be 1 to 12 and day 1 to 31
 * (whether the day exists in the month is not checked here). year is null when not written.
 */
function leadingDate(line: string): LeadingDate | null {
  throw new Error("not implemented");
}
// FACTORY:END leading-date

// FACTORY:BEGIN trailing-money
/**
 * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
 * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
 * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
 * (any case) belongs to the money token before it. Take money tokens from the end while they
 * last. amounts are in line order; text is the remaining tokens joined with one space.
 */
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  throw new Error("not implemented");
}
// FACTORY:END trailing-money

// FACTORY:BEGIN heading-direction
/**
 * The direction a section heading announces, or null to leave the section unchanged. null for a
 * line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere). Else,
 * matching whole words or phrases without regard to case: any of IN_HEADINGS means "in", any of
 * OUT_HEADINGS means "out"; both or neither give null.
 */
function headingDirection(line: string): Direction | null {
  throw new Error("not implemented");
}
// FACTORY:END heading-direction

// FACTORY:BEGIN resolve-year
/**
 * The date with the given month and day in the latest year that makes it on or before `endDate`
 * (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
 */
function resolveYear(month: number, day: number, endDate: string): string | null {
  throw new Error("not implemented");
}
// FACTORY:END resolve-year

// FACTORY:BEGIN statement-direction
/**
 * Whether a statement row is money in or out. The first that applies:
 * 1. amount.explicit;
 * 2. amount.cents < 0 (written with a minus or parentheses): "out" for "checking" and "savings",
 *    "in" for "credit" and "loan";
 * 3. balance and previousBalance are both not null and balance - previousBalance equals plus or
 *    minus Math.abs(amount.cents): for "checking" and "savings" a rise is "in" and a fall "out";
 *    for "credit" and "loan" the balance is what is owed, so a rise is "out" and a fall "in";
 * 4. section, if not null;
 * 5. "out".
 */
function statementDirection(amount: ParsedAmount, type: Account["type"], balance: number | null, previousBalance: number | null, section: Direction | null): Direction {
  throw new Error("not implemented");
}
// FACTORY:END statement-direction

// FACTORY:BEGIN statement-rows
/**
 * The transactions in the text lines of a statement. Line numbers are 1-based.
 * For each line: if leadingDate(line) is null, only update the section: headingDirection(line),
 * if not null, becomes the current section. Otherwise it is a transaction line:
 * - after the date an optional second date (leadingDate of the rest) is dropped;
 * - {text, amounts} = trailingMoney(what remains). The first amount is the amount; if there are
 *   several, the last one is the running balance (its cents), else the balance is null;
 * - the date: isoDate(year, month, day) when the year is written, else resolveYear(month, day,
 *   endDate);
 * - the line gives no row, and is listed in skippedLines, if the date is null, there is no amount,
 *   the amount is zero, or text is "";
 * - else direction = statementDirection(amount, type, balance, the balance of the previous row
 *   (null if it had none or there is no previous row), section), and the row is {date,
 *   description: cleanDescription(text), amountCents: the absolute amount, negative for "out"}.
 * Text on following lines is ignored. Rows keep line order.
 */
export function statementRows(lines: string[], type: Account["type"], endDate: string): ReadResult {
  throw new Error("not implemented");
}
// FACTORY:END statement-rows

// FACTORY:BEGIN full-dates
/**
 * Every date with a year in `text`, in order, with its start and end (exclusive) index. Forms:
 * M/D/YYYY, M/D/YY (20YY), YYYY-MM-DD, and "Jan 5, 2026" (month names as in leadingDate; the
 * comma is optional). A form inside a longer run of digits doesn't count. Impossible dates are
 * left out.
 */
function fullDates(text: string): FullDate[] {
  throw new Error("not implemented");
}
// FACTORY:END full-dates

// FACTORY:BEGIN guess-statement-end
/**
 * The statement's last day, or null. First: the second date of the first range found, line by line:
 * two neighbouring fullDates on one line with only "-", "\u2013", "\u2014", "to" or "through"
 * (with any spaces, any case) between them. Else the latest full date anywhere that is no later
 * than `today` (YYYY-MM-DD) plus 60 days (compute in UTC). Else null.
 */
export function guessStatementEnd(lines: string[], today: string): string | null {
  throw new Error("not implemented");
}
// FACTORY:END guess-statement-end

// FACTORY:BEGIN duplicate-rows
/**
 * One boolean per row: true if an existing transaction has the same date and amountCents. Each
 * existing transaction covers at most one row, earlier rows first.
 */
export function duplicateRows(rows: ImportRow[], existing: Transaction[]): boolean[] {
  throw new Error("not implemented");
}
// FACTORY:END duplicate-rows

// FACTORY:BEGIN is-imported-account
/**
 * True if the account id starts with "import-account-".
 */
export function isImportedAccount(accountId: string): boolean {
  throw new Error("not implemented");
}
// FACTORY:END is-imported-account

// FACTORY:BEGIN list-imports
/**
 * The imports in the transactions, grouped from ids of the form "import-<uuid>-<n>" (uuid: 8-4-4-4-12
 * hex digits; n: digits). Other ids are ignored. Per import: importId (the uuid), accountId (of its
 * first transaction), count, from and to (earliest and latest date). Sorted by `to`, newest first,
 * then importId ascending, with plain < and >.
 */
export function listImports(transactions: Transaction[]): ImportSummary[] {
  throw new Error("not implemented");
}
// FACTORY:END list-imports
