target: packages/shared/src/statement.ts
markers: clean-description, find-header, longest-text-column, guess-columns, guess-csv-mapping, csv-rows

## Functions

```ts
/**
 * A description from bank text: each control character (/\p{Cc}/gu) replaced by a space, runs of
 * whitespace collapsed to one space, trimmed, then cut to the first MAX_DESCRIPTION code points
 * (Array.from, so a surrogate pair is never split).
 */
function cleanDescription(text: string): string {
  throw new Error("not implemented");
}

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

/**
 * Of the columns not in `used`, the one whose trimmed cells have the greatest total length over
 * `records`; the lowest index on a tie. -1 if no unused column has any text.
 */
function longestTextColumn(records: CsvRecord[], used: ReadonlySet<number>): number {
  throw new Error("not implemented");
}

/**
 * Columns of a file without a header, from the first record only: date is the first column where
 * parseStatementDate is not null; amount is {kind: "single"} at the first other column where
 * parseStatementAmount is not null; description is longestTextColumn([first record], {date,
 * amount}) (may be -1). headerRow is -1. null without records, a date or an amount.
 */
function guessColumns(records: CsvRecord[]): CsvColumns | null {
  throw new Error("not implemented");
}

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
```

## Context

Types and constants are at the top of packages/shared/src/statement.ts (lines 1-50); read them there.
parseCsv, parseStatementDate and parseStatementAmount are already in the file.

## Tests

packages/shared/src/statement.test.ts: describe blocks guessCsvMapping and csvRows.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. Pure code: no Node APIs, no zod. Money is integer cents, never -0 (write `x === 0 ? 0 : -x`). Compare strings with < and >, not localeCompare. In a regex, write the minus sign as \u2212.
