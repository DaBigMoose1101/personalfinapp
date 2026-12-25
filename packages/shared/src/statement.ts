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
 * - at most one "$", only at the start or right after a leading sign or "(" ("$5", "$-5", "-$5",
 *   "($5)", "$(5)"); a "$" anywhere else ("1$2", "5$") makes it null;
 * - the number: digits, either plain or with comma groups of exactly three ("1,234,567"), then
 *   optionally "." and 1 or 2 digits. ".5", "1,23", "1.234" and inner spaces are null.
 * An absolute value over MAX_AMOUNT_CENTS is null (exactly the maximum is allowed). Zero is
 * cents 0, never -0. An empty text is null. Never throws.
 */
export function parseStatementAmount(text: string): ParsedAmount | null {
  const s = text.trim();
  if (s.length === 0) return null;

  // Extract optional trailing CR/DR (case insensitive, with optional spaces before)
  let explicit: "in" | "out" | null = null;
  const upper = s.toUpperCase();
  if (upper.endsWith("CR") || upper.endsWith("DR")) {
    explicit = upper.endsWith("CR") ? "in" : "out";
    const before = s.slice(0, -2);
    const trimmedBefore = before.trimEnd();
    if (trimmedBefore.length === 0) return null;
  }

  let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;

  // Handle "$" - must be at the very start, or right after a leading sign or "("
  let dollarUsed = false;
  if (amountPart.includes("$")) {
    const dollarIndex = amountPart.indexOf("$");
    const validDollarPos = dollarIndex === 0
      || (dollarIndex === 1 && (amountPart[0] === "+" || amountPart[0] === "-" || amountPart.charCodeAt(0) === 0x2212 || amountPart[0] === "("));
    if (!validDollarPos) return null;
    amountPart = amountPart.replace("$", "");
    dollarUsed = true;
  }

  // Check for signs - at most one sign type allowed
  let negative = false;
  let signUsed = false;

  // Leading sign: +, -, − (U+2212)
  if (amountPart.length > 0 && (amountPart[0] === "+" || amountPart[0] === "-" || amountPart.charCodeAt(0) === 0x2212)) {
    if (amountPart[0] !== "+") {
      negative = true;
    }
    signUsed = true;
    amountPart = amountPart.slice(1);
    if (amountPart.length === 0) return null;
  }

  // Parentheses around the number
  if (amountPart[0] === "(") {
    if (signUsed) return null;
    if (amountPart[amountPart.length - 1] !== ")") return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(1, -1);
    if (amountPart.length === 0) return null;
  }

  // Trailing sign: -, − (U+2212) - not +
  if (amountPart.length > 0 && (amountPart[amountPart.length - 1] === "-" || amountPart.charCodeAt(amountPart.length - 1) === 0x2212)) {
    if (signUsed) return null;
    negative = true;
    signUsed = true;
    amountPart = amountPart.slice(0, -1);
    if (amountPart.length === 0) return null;
  }

  // Parse the number: digits, either plain or with comma groups of exactly 3, optionally "." and 1-2 digits
  const numMatch = amountPart.match(/^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/);
  if (!numMatch) return null;

  const wholeStr = numMatch[1]!.replace(/,/g, "");
  const fracStr = numMatch[2] || "";
  const whole = Number(wholeStr);
  const frac = Number(fracStr.padEnd(2, "0"));
  const cents = whole * 100 + frac;

  // Check MAX_AMOUNT_CENTS
  if (cents > MAX_AMOUNT_CENTS) return null;

  // Apply sign, zero is never -0
  const resultCents = negative ? (cents === 0 ? 0 : -cents) : cents;

  return { cents: resultCents, explicit };
}
// FACTORY:END parse-statement-amount

// FACTORY:BEGIN iso-date
/**
 * "YYYY-MM-DD" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years
 * included; else null.
 */
function isoDate(year: number, month: number, day: number): string | null {
  if (year < 1000 || year > 9999) return null;
  if (month < 1 || month > 12) return null;

  const daysInMonth = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  // Leap year check
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
  if (isLeap) daysInMonth[2] = 29;

  if (day < 1 || day > daysInMonth[month]!) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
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
  const s = text.trim();
  if (s.length === 0) return null;

  // Try YYYY-MM-DD format (with optional time suffix)
  const ymdMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:.*)?$/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]!);
    const month = Number(ymdMatch[2]!);
    const day = Number(ymdMatch[3]!);
    return isoDate(year, month, day);
  }

  // Try M/D/YYYY, M/D/YY, M-D-YYYY, M-D-YY (separators must match)
  const sepMatch = s.match(/^(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})$/);
  if (sepMatch) {
    const month = Number(sepMatch[1]!);
    const day = Number(sepMatch[3]!);
    let year = Number(sepMatch[4]!);
    if (year < 100) year += 2000; // 2-digit year: 20YY
    return isoDate(year, month, day);
  }

  return null;
}
// FACTORY:END parse-statement-date

// FACTORY:BEGIN delimiter-of
/**
 * The delimiter of a CSV text: whichever of ",", ";" and tab occurs most often outside double
 * quotes in the first non-blank line; "," on a tie, or when none occurs. A line ends at CR or LF
 * outside quotes. Blank means only whitespace.
 */
function delimiterOf(text: string): "," | ";" | "\t" {
  // Find the first non-blank line
  let inQuotes = false;
  let lineStart = 0;
  let lineEnd = 0;
  let foundNonBlank = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if ((ch === "\r" || ch === "\n") && !inQuotes) {
      // End of line
      const line = text.slice(lineStart, i);
      if (!/^\s*$/.test(line)) {
        // Found non-blank line
        lineEnd = i;
        foundNonBlank = true;
        break;
      }
      lineStart = i + 1;
      if (ch === "\r" && text[i + 1] === "\n") {
        lineStart = i + 2;
      }
    }
  }

  // If no line break found, the entire text is one line
  if (!foundNonBlank) {
    const line = text.slice(lineStart);
    if (/^\s*$/.test(line)) {
      // All blank, return comma
      return ",";
    }
    lineEnd = text.length;
  }

  // Count delimiters outside quotes in the first non-blank line
  const firstLine = text.slice(lineStart, lineEnd);
  let inQ = false;
  let commaCount = 0;
  let semiCount = 0;
  let tabCount = 0;

  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQ = !inQ;
    } else if (!inQ) {
      if (ch === ",") commaCount++;
      else if (ch === ";") semiCount++;
      else if (ch === "\t") tabCount++;
    }
  }

  // Return the delimiter with the highest count, comma on tie
  if (semiCount > commaCount && semiCount > tabCount) return ";";
  if (tabCount > commaCount && tabCount > semiCount) return "\t";
  return ",";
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
  // Strip leading BOM
  if (text.length > 0 && text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }

  const delimiter = delimiterOf(text);
  const records: CsvRecord[] = [];

  let i = 0;
  const len = text.length;
  let lineNumber = 1;
  let currentCells: string[] = [];
  let currentCell = "";
  let inQuotes = false;
  let recordStartLine = 1;
  let lineRaw = "";

  while (i < len) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < len && text[i + 1] === '"') {
          currentCell += '"';
          lineRaw += ch;
          i += 2;
        } else {
          inQuotes = false;
          lineRaw += ch;
          i++;
        }
      } else if (ch === "\r" || ch === "\n") {
        currentCell += ch;
        lineRaw += ch;
        lineNumber++;

        if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") {
          i += 2;
        } else {
          i++;
        }
      } else {
        currentCell += ch;
        lineRaw += ch;
        i++;
      }
    } else {
      if (ch === '"' && currentCell.length === 0) {
        inQuotes = true;
        lineRaw += ch;
        i++;
      } else if (ch === delimiter) {
        currentCells.push(currentCell);
        lineRaw += ch;
        currentCell = "";
        i++;
      } else if (ch === "\r" || ch === "\n") {
        currentCells.push(currentCell);
        lineRaw += ch;

        if (!/^\s*$/.test(lineRaw)) {
          records.push({ line: recordStartLine, cells: [...currentCells] });
        }

        currentCells = [];
        currentCell = "";
        lineRaw = "";
        recordStartLine = lineNumber + 1;
        lineNumber++;

        if (ch === "\r" && i + 1 < len && text[i + 1] === "\n") {
          i += 2;
        } else {
          i++;
        }
      } else {
        currentCell += ch;
        lineRaw += ch;
        i++;
      }
    }
  }

  // Final record (no trailing line break)
  if (lineRaw.length > 0 && !/^\s*$/.test(lineRaw)) {
    currentCells.push(currentCell);
    records.push({ line: recordStartLine, cells: [...currentCells] });
  }

  return records;
}
// FACTORY:END parse-csv

// FACTORY:BEGIN clean-description
/**
 * A description from bank text: each control character (/\p{Cc}/gu) replaced by a space, runs of
 * whitespace collapsed to one space, trimmed, then cut to the first MAX_DESCRIPTION code points
 * (Array.from, so a surrogate pair is never split).
 */
function cleanDescription(text: string): string {
  // Replace each control character with a space
  let result = text.replace(/\p{Cc}/gu, " ");
  // Collapse runs of whitespace to one space
  result = result.replace(/\s+/g, " ");
  // Trim
  result = result.trim();
  // Cut to first MAX_DESCRIPTION code points (Array.from avoids splitting surrogate pairs)
  if (result.length > 0) {
    const chars = Array.from(result);
    if (chars.length > MAX_DESCRIPTION) {
      result = chars.slice(0, MAX_DESCRIPTION).join("");
    }
  }
  return result;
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
  const limit = Math.min(records.length, 20);
  for (let i = 0; i < limit; i++) {
    const lowerCells = records[i]!.cells.map((c) => c.trim().toLowerCase());

    // Find date column (earliest name from DATE_NAMES)
    let dateCol = -1;
    for (const name of DATE_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { dateCol = idx; break; }
    }
    if (dateCol === -1) continue;

    // Find amount name column
    let amountNameCol = -1;
    for (const name of AMOUNT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { amountNameCol = idx; break; }
    }

    // Find out column
    let outCol = -1;
    for (const name of OUT_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { outCol = idx; break; }
    }

    // Find in column
    let inCol = -1;
    for (const name of IN_NAMES) {
      const idx = lowerCells.indexOf(name);
      if (idx !== -1) { inCol = idx; break; }
    }

    // Must have date AND (amount name OR both out and in)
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

    // Determine amount type
    let amount: CsvColumns["amount"];
    if (hasOut && hasIn) {
      amount = { kind: "split", out: outCol, in: inCol };
    } else {
      amount = { kind: "single", column: amountNameCol! };
    }

    return { headerRow: i, date: dateCol, description: descCol, amount };
  }
  return null;
}
// FACTORY:END find-header

// FACTORY:BEGIN longest-text-column
/**
 * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
 * `records`; the lowest index on a tie. -1 if no unused column has any text.
 */
function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  // Determine the number of columns from the first record
  if (records.length === 0) return -1;
  const numCols = records[0]!.cells.length;

  let bestCol = -1;
  let bestTotal = -1;

  for (let col = 0; col < numCols; col++) {
    if (used.has(col)) continue;

    let total = 0;
    for (const record of records) {
      const cell = record.cells[col]!;
      if (cell !== undefined) {
        total += cell.trim().length;
      }
    }

    if (total > bestTotal) {
      bestTotal = total;
      bestCol = col;
    }
  }

  // -1 if no unused column has any text
  return bestTotal > 0 ? bestCol : -1;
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
  if (records.length === 0) return null;

  const first = records[0]!;
  const cells = first.cells;

  // Find date column: first column where parseStatementDate is not null
  let dateCol = -1;
  for (let col = 0; col < cells.length; col++) {
    if (parseStatementDate(cells[col]!) !== null) {
      dateCol = col;
      break;
    }
  }
  if (dateCol === -1) return null;

  // Find amount column: first OTHER column where parseStatementAmount is not null
  let amountCol = -1;
  for (let col = 0; col < cells.length; col++) {
    if (col === dateCol) continue;
    if (parseStatementAmount(cells[col]!) !== null) {
      amountCol = col;
      break;
    }
  }
  if (amountCol === -1) return null;

  // description = longestTextColumn([first record], {date, amount})
  const used = new Set<number>([dateCol, amountCol]);
  const descCol = longestTextColumn([first], used);

  return {
    headerRow: -1,
    date: dateCol,
    description: descCol,
    amount: { kind: "single", column: amountCol },
  };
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
  // Try findHeader first, fall back to guessColumns
  let columns = findHeader(records);
  if (columns === null) {
    columns = guessColumns(records);
  }
  if (columns === null) return null;

  // Replace description of -1 with longestTextColumn
  let description = columns.description;
  if (description === -1) {
    const recordsAfter = records.slice(columns.headerRow + 1);
    const usedCols = new Set<number>([columns.date]);
    if (columns.amount.kind === "single") {
      usedCols.add(columns.amount.column);
    } else {
      usedCols.add(columns.amount.out);
      usedCols.add(columns.amount.in);
    }
    description = longestTextColumn(recordsAfter, usedCols);
  }

  // Determine positiveIs for single amount
  let amount: CsvMapping["amount"];
  if (columns.amount.kind === "split") {
    amount = { kind: "split", out: columns.amount.out, in: columns.amount.in };
  } else {
    // Determine positiveIs
    let positiveIs: "in" | "out" = "in";
    if (type === "credit" || type === "loan") {
      const recordsAfter = records.slice(columns.headerRow + 1);
      let total = 0;
      let positive = 0;
      for (const record of recordsAfter) {
        const cell = record.cells[columns.amount.column];
        if (cell !== undefined) {
          const parsed = parseStatementAmount(cell);
          if (parsed !== null && parsed.cents !== 0) {
            total++;
            if (parsed.cents > 0) positive++;
          }
        }
      }
      if (total > 0 && positive > total / 2) {
        positiveIs = "out";
      }
    }
    amount = { kind: "single", column: columns.amount.column, positiveIs };
  }

  return { headerRow: columns.headerRow, date: columns.date, description, amount };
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
  const rows: ImportRow[] = [];
  const skippedLines: number[] = [];

  const recordsAfter = mapping.headerRow === -1 ? records : records.slice(mapping.headerRow + 1);

  for (const record of recordsAfter) {
    // Get date cell (empty string when missing)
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
      // else positiveIs "in": use written sign (already set)
    } else {
      // Split
      const outCell = record.cells[mapping.amount.out] ?? "";
      const inCell = record.cells[mapping.amount.in] ?? "";
      const outParsed = parseStatementAmount(outCell);
      const inParsed = parseStatementAmount(inCell);

      const outCounts = outParsed !== null && outParsed.cents !== 0;
      const inCounts = inParsed !== null && inParsed.cents !== 0;

      if (!outCounts && !inCounts) {
        skippedLines.push(record.line);
        continue;
      }
      if (outCounts && inCounts) {
        skippedLines.push(record.line);
        continue;
      }

      hasAmount = true;

      // Fix: explicit must override column logic
      const p = outCounts ? outParsed! : inParsed!;
      if (p.explicit === "in") {
        amountCents = Math.abs(p.cents);
      } else if (p.explicit === "out") {
        amountCents = -Math.abs(p.cents);
      } else if (outCounts) {
        amountCents = -Math.abs(p.cents);
      } else {
        amountCents = Math.abs(p.cents);
      }
    }

    // Check for zero amount
    if (!hasAmount || amountCents === 0) {
      skippedLines.push(record.line);
      continue;
    }

    // Get description
    let description = "";
    if (mapping.description !== -1) {
      const descCell = record.cells[mapping.description];
      if (descCell !== undefined) {
        description = cleanDescription(descCell);
      }
    }

    rows.push({ date, description, amountCents });
  }

  return { rows, skippedLines };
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
  const trimmed = line.trimStart();

  // Try M/D pattern: M/D, M/D/YY (20YY), or M/D/YYYY
  const mDMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(\s|$)/);
  if (mDMatch) {
    const month = Number(mDMatch[1]!);
    const day = Number(mDMatch[2]!);
    let year: number | null = null;
    if (mDMatch[3]) {
      year = Number(mDMatch[3]!);
      if (year < 100) year += 2000;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const rest = trimmed.slice(mDMatch[0]!.length);
    return { month, day, year, rest };
  }

  // Try month name pattern: "Jan 5", "Jan 5, 2026", "January 5", etc.
  // Month names: full name, first 3 letters, or "sept", any case, optionally followed by "."
  const monthNameAlternatives = MONTH_NAMES.map(m => m); // full names
  const firstThree = MONTH_NAMES.map(m => m.slice(0, 3)); // first three letters
  const allMonthNames = [...new Set([...monthNameAlternatives, ...firstThree, "sept"])];
  allMonthNames.sort((a, b) => b.length - a.length);

  const monthNamePattern = allMonthNames.join("|");
  const monthMatch = trimmed.match(new RegExp(`^(${monthNamePattern})\\.?\\s+(\\d{1,2})(?:,\\s*(\\d{4}))?(\\s|$)`, "i"));

  if (monthMatch) {
    const monthStr = monthMatch[1]!.toLowerCase();
    let month = 0;
    for (let i = 0; i < MONTH_NAMES.length; i++) {
      if (
        monthStr === MONTH_NAMES[i] ||
        monthStr === MONTH_NAMES[i]!.slice(0, 3) ||
        (monthStr === "sept" && i === 8)
      ) {
        month = i + 1;
        break;
      }
    }
    if (month === 0) return null;

    const day = Number(monthMatch[2]!);
    let year: number | null = null;
    if (monthMatch[3]) {
      year = Number(monthMatch[3]!);
    }
    if (day < 1 || day > 31) return null;

    const rest = trimmed.slice(monthMatch[0]!.length);
    return { month, day, year, rest };
  }

  return null;
}
// FACTORY:END leading-date

// FACTORY:BEGIN trailing-money
/**
 * Splits the money amounts off the end of a line. The line is split at whitespace into tokens. A
 * money token is one that parseStatementAmount accepts AND that has exactly two decimals (a "."
 * followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"). A separate token "CR" or "DR"
 * (any case) belongs to the token before it only when that
 * token is a money token; anywhere else it is ordinary text and stays in `text`. Take money tokens from the end while they
 * last. amounts are in line order; text is the remaining tokens joined with one space.
 */
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] } {
  // Split the line at whitespace into tokens
  const tokens = line.trim().split(/\s+/);
  const amounts: ParsedAmount[] = [];

  // First, handle CR/DR tokens: a separate token "CR" or "DR" (any case) belongs to the money token before it
  // We need to process from the end, so let's first merge CR/DR into the preceding token
  const processedTokens: string[] = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i]!;
    const upper = token.toUpperCase();
    if (upper === "CR" || upper === "DR") {
      // This CR/DR belongs to the previous token only when that token is itself a money token
      if (processedTokens.length > 0) {
        const prevToken = processedTokens[processedTokens.length - 1]!;
        // Check if the previous token is a money token (parseStatementAmount accepts it and has two decimals)
        const hasTwoDecimals = /\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i.test(prevToken);
        const prevParsed = parseStatementAmount(prevToken);
        if (prevParsed !== null && hasTwoDecimals) {
          processedTokens[processedTokens.length - 1] = prevToken + " " + token;
        } else {
          processedTokens.push(token);
        }
      } else {
        // CR/DR at start of line doesn't belong to anything
        processedTokens.push(token);
      }
    } else {
      processedTokens.push(token);
    }
    i++;
  }

  // Now take money tokens from the end while they last
  // A money token is one that parseStatementAmount accepts AND that has exactly two decimals
  // (a "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR")
  while (processedTokens.length > 0) {
    const lastToken = processedTokens[processedTokens.length - 1]!;
    // Check if it has exactly two decimals: "." followed by two digits, then only ")", "-", "\u2212", "CR" or "DR"
    const hasTwoDecimals = /\.\d{2}\s*[)\u2212-]?\s*(CR|DR)?$/i.test(lastToken);
    if (!hasTwoDecimals) break;

    const parsed = parseStatementAmount(lastToken);
    if (parsed === null) break;

    amounts.push(parsed);
    processedTokens.pop();
  }

  // amounts are in line order (they were collected from end, so reverse)
  amounts.reverse();

  // text is the remaining tokens joined with one space
  const text = processedTokens.join(" ");

  return { text, amounts };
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
  // null for a line with a leading date (leadingDate) or an amount (a digit, ".", two digits anywhere)
  if (leadingDate(line) !== null) return null;
  if (/\d\.\d{2}/.test(line)) return null;

  const lower = line.trim().toLowerCase();

  let hasIn = false;
  let hasOut = false;

  for (const heading of IN_HEADINGS) {
    if (new RegExp(`\\b${heading}\\b`, "i").test(line)) {
      hasIn = true;
    }
  }

  for (const heading of OUT_HEADINGS) {
    if (new RegExp(`\\b${heading}\\b`, "i").test(line)) {
      hasOut = true;
    }
  }

  if (hasIn && hasOut) return null;
  if (hasIn) return "in";
  if (hasOut) return "out";
  return null;
}
// FACTORY:END heading-direction

// FACTORY:BEGIN resolve-year
/**
 * The date with the given month and day in the latest year that makes it on or before `endDate`
 * (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
 */
function resolveYear(month: number, day: number, endDate: string): string | null {
  // The date with the given month and day in the latest year that makes it on or before `endDate`
  // (YYYY-MM-DD), trying endDate's year and up to 8 years before (for 29 February); null if none.
  const endYear = Number(endDate.slice(0, 4));

  for (let year = endYear; year >= endYear - 8; year--) {
    const date = isoDate(year, month, day);
    if (date !== null && date <= endDate) {
      return date;
    }
  }

  return null;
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
  // 1. amount.explicit
  if (amount.explicit === "in") return "in";
  if (amount.explicit === "out") return "out";

  // 2. amount.cents < 0 (written with a minus or parentheses)
  if (amount.cents < 0) {
    if (type === "checking" || type === "savings") return "out";
    if (type === "credit" || type === "loan") return "in";
  }

  // 3. balance and previousBalance are both not null and balance - previousBalance equals plus or minus Math.abs(amount.cents)
  if (balance !== null && previousBalance !== null) {
    const diff = balance - previousBalance;
    const absAmount = Math.abs(amount.cents);
    if (diff === absAmount || diff === -absAmount) {
      if (type === "checking" || type === "savings") {
        // rise is "in" and fall is "out"
        return diff > 0 ? "in" : "out";
      }
      if (type === "credit" || type === "loan") {
        // balance is what is owed, so rise is "out" and fall is "in"
        return diff > 0 ? "out" : "in";
      }
    }
  }

  // 4. section, if not null
  if (section !== null) return section;

  // 5. "out"
  return "out";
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
  const rows: ImportRow[] = [];
  const skippedLines: number[] = [];
  let section: Direction | null = null;
  let previousBalance: number | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const leading = leadingDate(line);

    if (leading === null) {
      const dir = headingDirection(line);
      if (dir !== null) {
        section = dir;
      }
      continue;
    }

    let rest = leading.rest;
    const secondDate = leadingDate(rest);
    if (secondDate !== null) {
      rest = secondDate.rest;
    }

    const { text, amounts } = trailingMoney(rest);

    const date = leading.year !== null
      ? isoDate(leading.year, leading.month, leading.day)
      : resolveYear(leading.month, leading.day, endDate);

    if (date === null || amounts.length === 0 || amounts[0]!.cents === 0 || text === "") {
      skippedLines.push(i + 1);
      continue;
    }

    const amount = amounts[0]!;
    const balance = amounts.length > 1 ? amounts[amounts.length - 1]!.cents : null;
    const direction = statementDirection(amount, type, balance, previousBalance, section);
    const amountCents = direction === "out" ? -Math.abs(amount.cents) : Math.abs(amount.cents);

    rows.push({
      date,
      description: cleanDescription(text),
      amountCents,
    });

    previousBalance = balance !== null ? balance : null;
  }

  return { rows, skippedLines };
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
  const results: FullDate[] = [];

  // Build month name alternatives for regex (special order for September)
  const monthAlts: string[] = [];
  for (const m of MONTH_NAMES) {
    const short = m.substring(0, 3);
    if (m === 'september') {
      monthAlts.push('sept', short, m);
    } else {
      monthAlts.push(short, m);
    }
  }
  const monthPattern = monthAlts.join('|');

  // Combined pattern for all date formats (non-capturing outer group)
  const dateRegex = new RegExp(
    `(?<![\\da-z])` +
    `(?:` +
    `(?:(\\d{1,2})/(\\d{1,2})/(\\d{4}|\\d{2}))` + // M/D/YYYY or M/D/YY
    `|(?:(\\d{4})-(\\d{2})-(\\d{2}))` + // YYYY-MM-DD
    `|(${monthPattern})\\.?\\s+(\\d{1,2}),?\\s+(\\d{4})` + // Month name format
    `)` +
    `(?![\\d/])`,
    'gi'
  );

  let match: RegExpExecArray | null;
  while ((match = dateRegex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;

    let year: number, month: number, day: number;

    if (match[3] !== undefined) {
      // M/D/YYYY or M/D/YY format
      month = parseInt(match[1]!, 10);
      day = parseInt(match[2]!, 10);
      let yearStr = match[3]!;
      year = parseInt(yearStr, 10);
      if (yearStr.length === 2) year += 2000;
    } else if (match[4] !== undefined) {
      // YYYY-MM-DD format
      year = parseInt(match[4]!, 10);
      month = parseInt(match[5]!, 10);
      day = parseInt(match[6]!, 10);
    } else {
      // Month name format
      const monthStr = match[7]!.toLowerCase();
      let monthIdx = MONTH_NAMES.findIndex(m => m === monthStr || m.slice(0, 3) === monthStr || (monthStr === "sept" && m === "september")) + 1;
      if (monthIdx === 0) continue;
      month = monthIdx;
      day = parseInt(match[8]!, 10);
      year = parseInt(match[9]!, 10);
    }

    const dateStr = isoDate(year, month, day);
    if (dateStr) {
      results.push({ date: dateStr, start, end });
    }
  }

  return results;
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
  // First: find two neighboring fullDates on one line with separator between them
  const separatorRegex = /^\s*(-|\u2013|\u2014|to|through)\s*$/i;

  for (const line of lines) {
    const dates = fullDates(line);
    for (let i = 0; i < dates.length - 1; i++) {
      const first = dates[i]!;
      const second = dates[i + 1]!;
      // Check if the text between them is only a separator
      const between = line.slice(first.end, second.start);
      if (separatorRegex.test(between)) {
        return second.date;
      }
    }
  }

  // Else: latest full date anywhere no later than today + 60 days (UTC)
  const todayDate = new Date(today + "T00:00:00Z");
  const cutoff = new Date(todayDate.getTime() + 60 * 24 * 60 * 60 * 1000);

  let latest: string | null = null;
  for (const line of lines) {
    const dates = fullDates(line);
    for (const d of dates) {
      if (d.date <= cutoff.toISOString().slice(0, 10)) {
        if (latest === null || d.date > latest) {
          latest = d.date;
        }
      }
    }
  }

  return latest;
}
// FACTORY:END guess-statement-end

// FACTORY:BEGIN duplicate-rows
/**
 * One boolean per row: true if an existing transaction has the same date and amountCents. Each
 * existing transaction covers at most one row, earlier rows first.
 */
export function duplicateRows(rows: ImportRow[], existing: Transaction[]): boolean[] {
  const used = new Set<number>();
  return rows.map((row) => {
    for (let i = 0; i < existing.length; i++) {
      if (!used.has(i) && existing[i]!.date === row.date && existing[i]!.amountCents === row.amountCents) {
        used.add(i);
        return true;
      }
    }
    return false;
  });
}
// FACTORY:END duplicate-rows

// FACTORY:BEGIN is-imported-account
/**
 * True if the account id starts with "import-account-".
 */
export function isImportedAccount(accountId: string): boolean {
  return accountId.startsWith("import-account-");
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
  const importRegex = /^import-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})-[0-9]+$/;
  const importMap = new Map<string, { accountId: string; count: number; from: string; to: string }>();

  for (const tx of transactions) {
    const match = tx.id.match(importRegex);
    if (match) {
      const importId = match[1]!;
      const existing = importMap.get(importId);
      if (existing) {
        existing.count++;
        if (tx.date < existing.from) existing.from = tx.date;
        if (tx.date > existing.to) existing.to = tx.date;
      } else {
        importMap.set(importId, {
          accountId: tx.accountId,
          count: 1,
          from: tx.date,
          to: tx.date,
        });
      }
    }
  }

  const result: ImportSummary[] = [];
  for (const [importId, data] of importMap) {
    result.push({ importId, ...data });
  }

  result.sort((a, b) => {
    if (a.to > b.to) return -1;
    if (a.to < b.to) return 1;
    if (a.importId < b.importId) return -1;
    if (a.importId > b.importId) return 1;
    return 0;
  });

  return result;
}
// FACTORY:END list-imports
