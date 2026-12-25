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

In the same file: leadingDate(line): LeadingDate|null ({month, day, year: number|null, rest}), trailingMoney(line): {text, amounts: ParsedAmount[]}, headingDirection(line), isoDate(year, month, day): string|null, resolveYear(month, day, endDate): string|null, statementDirection(amount, type, balance, previousBalance, section), cleanDescription(text). ImportRow = {date, description, amountCents}; ReadResult = {rows, skippedLines}.

## Tests

packages/shared/src/statement.test.ts: describe block statementRows.

## Constraints

Use only what the target file already imports and declares. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any`. Strict TypeScript with noUncheckedIndexedAccess (indexing gives `T | undefined`; use `!` only where the index is known valid, or charAt). Pure code, inputs never changed. Don't read the whole target file: the types are lines 1-45.
