target: packages/shared/src/statement.ts
markers: parse-statement-amount, iso-date, parse-statement-date, delimiter-of, parse-csv

## Functions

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
  throw new Error("not implemented");
}

/**
 * "YYYY-MM-DD" (padded) if year (1000 to 9999), month and day are a real calendar date, leap years
 * included; else null.
 */
function isoDate(year: number, month: number, day: number): string | null {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}

/**
 * The delimiter of a CSV text: whichever of ",", ";" and tab occurs most often outside double
 * quotes in the first non-blank line; "," on a tie, or when none occurs. A line ends at CR or LF
 * outside quotes. Blank means only whitespace.
 */
function delimiterOf(text: string): "," | ";" | "\t" {
  throw new Error("not implemented");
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
  throw new Error("not implemented");
}
```

## Context

Types and constants are at the top of packages/shared/src/statement.ts (lines 1-50); read them there.

## Tests

packages/shared/src/statement.test.ts: describe blocks parseStatementAmount, parseStatementDate, parseCsv (lines 27-120).

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. Pure code: no Node APIs, no zod. Money is integer cents, never -0 (write `x === 0 ? 0 : -x`). Compare strings with < and >, not localeCompare. In a regex, write the minus sign as \u2212.
