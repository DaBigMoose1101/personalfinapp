target: packages/shared/src/statement.ts
markers: statement-rows

## Functions

```ts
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
```

## Context

Already in the same file:
```ts
type LeadingDate = { month: number; day: number; year: number | null; rest: string };
type ParsedAmount = { cents: number; explicit: "in" | "out" | null };
type Direction = "in" | "out";
type ImportRow = { date: string; description: string; amountCents: number };
type ReadResult = { rows: ImportRow[]; skippedLines: number[] };
function leadingDate(line: string): LeadingDate | null;
function trailingMoney(line: string): { text: string; amounts: ParsedAmount[] };
function headingDirection(line: string): Direction | null;
function isoDate(year: number, month: number, day: number): string | null;
function resolveYear(month: number, day: number, endDate: string): string | null;
function statementDirection(amount: ParsedAmount, type: Account["type"], balance: number | null, previousBalance: number | null, section: Direction | null): Direction;
function cleanDescription(text: string): string;
```

## Tests

packages/shared/src/statement.test.ts: describe block statementRows.

## Constraints

Use only what the target file already imports and declares, plus the functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`). Inputs never changed.
Everything you need is in this brief: DO NOT read or search any file. Think briefly and call write_function at once. Write code without comments inside the body.
