target: packages/shared/src/statement.ts
markers: parse-statement-amount, iso-date, parse-statement-date, parse-csv

## Current code

```ts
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
    const betweenPart = before.slice(trimmedBefore.length);
    if (!/^\s*$/.test(betweenPart)) return null;
  }

  let amountPart = explicit !== null ? s.slice(0, -2).trimEnd() : s;

  // Count $ signs - must be 0 or 1
  const dollarCount = (amountPart.match(/\$/g) || []).length;
  if (dollarCount > 1) return null;
  amountPart = amountPart.replace(/\$/, "");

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

  // Parse the number: digits with comma groups of exactly 3, optionally "." and 1-2 digits
  const numMatch = amountPart.match(/^(\d{1,3}(?:,\d{3})*)(?:\.(\d{1,2}))?$/);
  if (!numMatch) return null;

  const wholeStr = numMatch[1].replace(/,/g, "");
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

  if (day < 1 || day > daysInMonth[month]) return null;

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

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
  const ymdMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|T|$)/);
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    return isoDate(year, month, day);
  }

  // Try M/D/YYYY, M/D/YY, M-D-YYYY, M-D-YY (separators must match)
  const sepMatch = s.match(/^(\d{1,2})([/-])(\d{1,2})\2(\d{2,4})$/);
  if (sepMatch) {
    const month = Number(sepMatch[1]);
    const day = Number(sepMatch[3]);
    let year = Number(sepMatch[4]);
    if (year < 100) year += 2000; // 2-digit year: 20YY
    return isoDate(year, month, day);
  }

  return null;
}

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
  if (currentCells.length > 0 || currentCell.length > 0) {
    currentCells.push(currentCell);
    if (!/^\s*$/.test(lineRaw)) {
      records.push({ line: recordStartLine, cells: [...currentCells] });
    }
  }

  return records;
}
```

## Diagnosis and fixes

`tsc` fails with TS2532/TS18048/TS2345 "possibly undefined" wherever an array element or regex group is used; add `!` (or a safe fallback) at each such place.
1. parse-statement-amount: "1234.56" and "10000000.00" give null. Plain digits of any length must be accepted: use /^(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.
2. parse-statement-date: "3/5/026" must be null: the year is (\d{4}|\d{2}). "2026-03-05 later" must be null: after the date only the end, or a space or "T" followed by /\d{1,2}:/: /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{1,2}:.*)?$/s.
3. parse-csv: `currentCell` is not reset after a line break, so it leaks into the next record; set currentCell = "" there. Line breaks inside quotes must also advance lineNumber (CRLF counts once; a lone CR or LF counts once); the next record's line is lineNumber after the record's ending break. A file that is just `"` must give [{ line: 1, cells: [""] }]: push the final record when lineRaw is not only whitespace, not based on cell contents.

## Context

isoDate, delimiterOf and MAX_AMOUNT_CENTS are in the file. ParsedAmount = { cents, explicit }; CsvRecord = { line, cells }.

## Tests

packages/shared/src/statement.test.ts: parseStatementAmount, parseStatementDate, parseCsv, csvRows.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
