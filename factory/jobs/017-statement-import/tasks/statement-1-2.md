target: packages/shared/src/statement.ts
markers: parse-csv

## Functions

```ts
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

delimiterOf(text) is in the same file. CsvRecord = { line: number; cells: string[] }.

## Tests

packages/shared/src/statement.test.ts: describe block parseCsv.

## Constraints

Use only what the target file already imports and declares. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`; use `!` only where the index is known valid, or charAt). Pure code, inputs never changed. Don't read the whole target file: the types are lines 1-45. Write the tab delimiter as "\t".
